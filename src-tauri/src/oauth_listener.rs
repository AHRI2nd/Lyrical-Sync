//! Bounded loopback OAuth transport. Callback authentication precedes event delivery.
use std::future::Future;
use std::io;
use std::net::SocketAddr;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{oneshot, Mutex};
use tokio::task::{JoinHandle, JoinSet};

struct Run {
    cancel: oneshot::Sender<()>,
    task: JoinHandle<()>,
}
pub struct OAuthServer {
    active: Mutex<Option<Run>>,
    start_cancellation: StartCancellation,
}

struct StartCancellation {
    requested: AtomicBool,
    notify: tokio::sync::Notify,
}

impl StartCancellation {
    const fn new() -> Self {
        Self {
            requested: AtomicBool::new(false),
            notify: tokio::sync::Notify::const_new(),
        }
    }

    fn reset(&self) {
        self.requested.store(false, Ordering::Release);
    }

    fn request(&self) {
        self.requested.store(true, Ordering::Release);
        self.notify.notify_waiters();
    }

    fn is_requested(&self) -> bool {
        self.requested.load(Ordering::Acquire)
    }

    async fn wait_for_retry(&self, delay: Duration) -> io::Result<()> {
        let notified = self.notify.notified();
        tokio::pin!(notified);
        notified.as_mut().enable();
        if self.is_requested() {
            return Err(io::Error::new(
                io::ErrorKind::Interrupted,
                "OAuth listener start was cancelled",
            ));
        }
        tokio::select! {
            _ = &mut notified => Err(io::Error::new(
                io::ErrorKind::Interrupted,
                "OAuth listener start was cancelled",
            )),
            _ = tokio::time::sleep(delay) => {
                if self.is_requested() {
                    Err(io::Error::new(
                        io::ErrorKind::Interrupted,
                        "OAuth listener start was cancelled",
                    ))
                } else {
                    Ok(())
                }
            }
        }
    }
}

const WINDOWS_BIND_RETRY_DELAYS: &[Duration] = &[
    Duration::from_millis(50),
    Duration::from_millis(100),
    Duration::from_millis(200),
    Duration::from_millis(400),
    Duration::from_millis(800),
];

async fn bind_with_retry<F, Fut>(
    mut bind: F,
    retry_delays: &[Duration],
    cancellation: &StartCancellation,
) -> io::Result<TcpListener>
where
    F: FnMut() -> Fut,
    Fut: Future<Output = io::Result<TcpListener>>,
{
    for attempt in 0..=retry_delays.len() {
        if cancellation.is_requested() {
            return Err(io::Error::new(
                io::ErrorKind::Interrupted,
                "OAuth listener start was cancelled",
            ));
        }
        match bind().await {
            Ok(listener) => return Ok(listener),
            Err(error)
                if error.kind() == io::ErrorKind::AddrInUse && attempt < retry_delays.len() =>
            {
                cancellation.wait_for_retry(retry_delays[attempt]).await?;
            }
            Err(error) => return Err(error),
        }
    }
    unreachable!("bind retry loop always returns on success or final error")
}

impl OAuthServer {
    pub const fn new() -> Self {
        Self {
            active: Mutex::const_new(None),
            start_cancellation: StartCancellation::new(),
        }
    }
    pub async fn cancel(&self) {
        self.start_cancellation.request();
        let mut active = self.active.lock().await;
        if let Some(run) = active.take() {
            let _ = run.cancel.send(());
            let _ = run.task.await;
        }
    }
    pub async fn start(
        &self,
        address: &str,
        state: String,
        emit: impl FnOnce(String) + Send + 'static,
    ) -> io::Result<SocketAddr> {
        if !(32..=128).contains(&state.len())
            || !state
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
        {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "Invalid OAuth state",
            ));
        }
        let mut active = self.active.lock().await;
        self.start_cancellation.reset();
        if let Some(run) = active.take() {
            let _ = run.cancel.send(());
            let _ = run.task.await;
        }
        let retry_delays = if cfg!(windows) {
            WINDOWS_BIND_RETRY_DELAYS
        } else {
            &[]
        };
        let listener = bind_with_retry(
            || {
                let address = address.to_owned();
                async move { TcpListener::bind(address).await }
            },
            retry_delays,
            &self.start_cancellation,
        )
        .await?;
        let address = listener.local_addr()?;
        let (cancel, cancellation) = oneshot::channel();
        let task = tokio::spawn(async move {
            if let Some(url) = wait_callback(
                Arc::new(listener),
                state,
                cancellation,
                Duration::from_secs(180),
                Duration::from_secs(2),
            )
            .await
            {
                emit(url);
            }
        });
        *active = Some(Run { cancel, task });
        Ok(address)
    }
}

fn parse_request(request: &[u8], expected: &str) -> Option<String> {
    let text = std::str::from_utf8(request).ok()?;
    let mut parts = text.lines().next()?.split_whitespace();
    if parts.next()? != "GET" {
        return None;
    }
    let target = parts.next()?;
    if !target.starts_with("/callback?") || target.contains('#') {
        return None;
    }
    if !matches!(parts.next()?, "HTTP/1.0" | "HTTP/1.1") || parts.next().is_some() {
        return None;
    }
    let url = reqwest::Url::parse(&format!("http://127.0.0.1:8888{target}")).ok()?;
    if url.path() != "/callback" {
        return None;
    }
    let pairs: Vec<_> = url.query_pairs().collect();
    let values = |name: &str| {
        pairs
            .iter()
            .filter(|(key, _)| key == name)
            .map(|(_, value)| value.as_ref())
            .collect::<Vec<_>>()
    };
    if values("state") != [expected] {
        return None;
    }
    let codes = values("code");
    let errors = values("error");
    if !((codes.len() == 1 && !codes[0].is_empty() && errors.is_empty())
        || (errors.len() == 1 && !errors[0].is_empty() && codes.is_empty()))
    {
        return None;
    }
    Some(url.into())
}

async fn handle_connection(mut stream: TcpStream, expected: String) -> Option<String> {
    let mut request = Vec::new();
    let mut chunk = [0u8; 1024];
    while !request.windows(4).any(|w| w == b"\r\n\r\n") {
        let read = stream.read(&mut chunk).await.ok()?;
        if read == 0 || request.len() + read > 8192 {
            return None;
        }
        request.extend_from_slice(&chunk[..read]);
    }
    let callback = parse_request(&request, &expected);
    let (status, body) = if callback.is_some() {
        ("200 OK", "Authorization received. Return to Lyrical Sync.")
    } else {
        ("400 Bad Request", "Invalid OAuth callback.")
    };
    let response = format!("HTTP/1.1 {status}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
    let _ = stream.write_all(response.as_bytes()).await;
    callback
}

async fn wait_callback(
    listener: Arc<TcpListener>,
    expected: String,
    mut cancellation: oneshot::Receiver<()>,
    lifetime: Duration,
    request_timeout: Duration,
) -> Option<String> {
    let deadline = tokio::time::sleep(lifetime);
    tokio::pin!(deadline);
    let mut clients = JoinSet::new();
    let result = loop {
        tokio::select! {
            biased;
            _ = &mut cancellation => break None,
            _ = &mut deadline => break None,
            result = clients.join_next(), if !clients.is_empty() => {
                if let Some(Ok(Some(callback))) = result { break Some(callback); }
            }
            accepted = listener.accept(), if clients.len() < 8 => {
                match accepted {
                    Ok((stream, _)) => {
                        let state = expected.clone();
                        clients.spawn(async move {
                            tokio::time::timeout(request_timeout, handle_connection(stream, state)).await.ok().flatten()
                        });
                    }
                    Err(_) => break None,
                }
            }
        }
    };
    clients.shutdown().await;
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    const STATE: &str = "0123456789abcdef0123456789abcdef";

    #[test]
    fn bind_retries_addr_in_use_then_succeeds() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let attempts = Arc::new(std::sync::atomic::AtomicUsize::new(0));
            let bind_attempts = attempts.clone();
            let listener = bind_with_retry(
                move || {
                    let attempt = bind_attempts.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                    async move {
                        if attempt < 2 {
                            Err(io::Error::from(io::ErrorKind::AddrInUse))
                        } else {
                            TcpListener::bind("127.0.0.1:0").await
                        }
                    }
                },
                &[Duration::ZERO, Duration::ZERO],
                &StartCancellation::new(),
            )
            .await
            .unwrap();
            assert_eq!(attempts.load(std::sync::atomic::Ordering::SeqCst), 3);
            assert!(listener.local_addr().is_ok());
        });
    }

    #[test]
    fn bind_does_not_retry_non_addr_in_use_errors() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let attempts = Arc::new(std::sync::atomic::AtomicUsize::new(0));
            let bind_attempts = attempts.clone();
            let error = bind_with_retry(
                move || {
                    bind_attempts.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                    async { Err(io::Error::from(io::ErrorKind::PermissionDenied)) }
                },
                &[Duration::ZERO, Duration::ZERO],
                &StartCancellation::new(),
            )
            .await
            .unwrap_err();
            assert_eq!(error.kind(), io::ErrorKind::PermissionDenied);
            assert_eq!(attempts.load(std::sync::atomic::Ordering::SeqCst), 1);
        });
    }

    #[test]
    fn bind_returns_addr_in_use_after_the_retry_limit() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let attempts = Arc::new(std::sync::atomic::AtomicUsize::new(0));
            let bind_attempts = attempts.clone();
            let error = bind_with_retry(
                move || {
                    bind_attempts.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                    async { Err(io::Error::from(io::ErrorKind::AddrInUse)) }
                },
                &[Duration::ZERO, Duration::ZERO, Duration::ZERO],
                &StartCancellation::new(),
            )
            .await
            .unwrap_err();
            assert_eq!(error.kind(), io::ErrorKind::AddrInUse);
            assert_eq!(attempts.load(std::sync::atomic::Ordering::SeqCst), 4);
        });
    }

    #[test]
    fn bind_retry_wait_is_cancelled_without_waiting_for_the_delay() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let cancellation = Arc::new(StartCancellation::new());
            let cancel_signal = cancellation.clone();
            let attempts = Arc::new(std::sync::atomic::AtomicUsize::new(0));
            let bind_attempts = attempts.clone();
            let cancel_task = tokio::spawn(async move {
                tokio::task::yield_now().await;
                cancel_signal.request();
            });
            let error = tokio::time::timeout(
                Duration::from_secs(1),
                bind_with_retry(
                    move || {
                        bind_attempts.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                        async { Err(io::Error::from(io::ErrorKind::AddrInUse)) }
                    },
                    &[Duration::from_secs(30)],
                    &cancellation,
                ),
            )
            .await
            .expect("cancel did not interrupt the retry delay")
            .unwrap_err();
            cancel_task.await.unwrap();
            assert_eq!(error.kind(), io::ErrorKind::Interrupted);
            assert_eq!(attempts.load(std::sync::atomic::Ordering::SeqCst), 1);
        });
    }

    #[test]
    fn an_externally_occupied_port_returns_addr_in_use_after_retries() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let occupied = TcpListener::bind("127.0.0.1:0").await.unwrap();
            let address = occupied.local_addr().unwrap();
            let server = OAuthServer::new();
            let error = server
                .start(&address.to_string(), STATE.into(), |_| {})
                .await
                .unwrap_err();
            assert_eq!(error.kind(), io::ErrorKind::AddrInUse);
            server.cancel().await;
            drop(occupied);
        });
    }

    #[test]
    fn expiry_releases_the_specific_listener() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let listener = std::sync::Arc::new(TcpListener::bind("127.0.0.1:0").await.unwrap());
            let weak = std::sync::Arc::downgrade(&listener);
            let (_cancel, cancellation) = oneshot::channel();
            let result = wait_callback(
                listener,
                STATE.into(),
                cancellation,
                Duration::from_millis(10),
                Duration::from_secs(1),
            )
            .await;
            assert!(result.is_none());
            assert!(
                weak.upgrade().is_none(),
                "expired listener was not released"
            );
        });
    }
    fn request(target: &str) -> String {
        format!("GET {target} HTTP/1.1\r\nHost: localhost\r\n\r\n")
    }

    #[test]
    fn only_auth_callbacks_with_the_expected_unique_state_are_accepted() {
        assert!(parse_request(
            request(&format!("/callback?code=ok&state={STATE}")).as_bytes(),
            STATE
        )
        .is_some());
        assert!(parse_request(
            request(&format!("/callback?error=access_denied&state={STATE}")).as_bytes(),
            STATE
        )
        .is_some());
        for target in [
            "/favicon.ico",
            "/callback?code=x&state=wrong",
            "/callback?state=0123456789abcdef0123456789abcdef",
            "/callback?code=x&state=0123456789abcdef0123456789abcdef&state=wrong",
            "/callback?code=x&error=x&state=0123456789abcdef0123456789abcdef",
        ] {
            assert!(
                parse_request(request(target).as_bytes(), STATE).is_none(),
                "{target}"
            );
        }
        assert!(parse_request(
            format!("POST /callback?code=x&state={STATE} HTTP/1.1\r\n\r\n").as_bytes(),
            STATE
        )
        .is_none());
    }

    async fn send(address: std::net::SocketAddr, target: &str) -> Vec<u8> {
        let mut stream = tokio::net::TcpStream::connect(address).await.unwrap();
        stream.write_all(request(target).as_bytes()).await.unwrap();
        let mut response = Vec::new();
        stream.read_to_end(&mut response).await.unwrap();
        response
    }

    async fn send_stale_callback(address: std::net::SocketAddr, target: &str) -> Vec<u8> {
        let mut stream = tokio::net::TcpStream::connect(address).await.unwrap();
        stream.write_all(request(target).as_bytes()).await.unwrap();
        let mut response = Vec::new();
        match stream.read_to_end(&mut response).await {
            Ok(_) => {}
            Err(error) if error.kind() == io::ErrorKind::ConnectionReset => {}
            Err(error) => panic!("stale callback response failed unexpectedly: {error}"),
        }
        response
    }

    #[test]
    fn idle_and_unrelated_connections_do_not_consume_the_callback() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
            let address = listener.local_addr().unwrap();
            let (_cancel, cancellation) = tokio::sync::oneshot::channel();
            let task = tokio::spawn(wait_callback(
                Arc::new(listener),
                STATE.into(),
                cancellation,
                Duration::from_secs(3),
                Duration::from_secs(2),
            ));
            let _idle = tokio::net::TcpStream::connect(address).await.unwrap();
            assert!(String::from_utf8(send(address, "/favicon.ico").await)
                .unwrap()
                .starts_with("HTTP/1.1 400"));
            send(address, &format!("/callback?code=ok&state={STATE}")).await;
            let result = tokio::time::timeout(Duration::from_secs(1), task)
                .await
                .unwrap()
                .unwrap();
            assert!(result.unwrap().contains("code=ok"));
        });
    }

    #[test]
    fn expiry_closes_idle_clients_and_stops_accepting_connections() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
            let address = listener.local_addr().unwrap();
            let (_cancel, cancellation) = tokio::sync::oneshot::channel();
            let listener = Arc::new(listener);
            let weak = Arc::downgrade(&listener);
            let task = tokio::spawn(wait_callback(
                listener,
                STATE.into(),
                cancellation,
                Duration::from_millis(100),
                Duration::from_secs(2),
            ));
            let mut idle = tokio::net::TcpStream::connect(address).await.unwrap();
            assert!(tokio::time::timeout(Duration::from_secs(2), task)
                .await
                .unwrap()
                .unwrap()
                .is_none());
            let mut response = [0; 1];
            match idle.read(&mut response).await {
                Ok(0) => {}
                Err(error) if error.kind() == std::io::ErrorKind::ConnectionReset => {}
                Ok(bytes_read) => panic!("expired idle client received {bytes_read} bytes"),
                Err(error) => panic!("expired idle client did not close cleanly: {error}"),
            }
            assert!(
                weak.upgrade().is_none(),
                "expired listener was not released"
            );
        });
    }

    #[test]
    fn retry_cancels_the_previous_login_and_rebinds_the_port() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            for _ in 0..10 {
                let server = OAuthServer::new();
                let (old_tx, mut old_rx) = tokio::sync::oneshot::channel();
                let address = server
                    .start("127.0.0.1:0", STATE.into(), move |url| {
                        let _ = old_tx.send(url);
                    })
                    .await
                    .unwrap();
                let _idle = tokio::net::TcpStream::connect(address).await.unwrap();
                let (new_tx, new_rx) = tokio::sync::oneshot::channel();
                server
                    .start(
                        &address.to_string(),
                        "fedcba9876543210fedcba9876543210".into(),
                        move |url| {
                            let _ = new_tx.send(url);
                        },
                    )
                    .await
                    .unwrap();
                let old_response =
                    send_stale_callback(address, &format!("/callback?code=old&state={STATE}")).await;
                if !old_response.is_empty() {
                    assert!(String::from_utf8(old_response)
                        .unwrap()
                        .starts_with("HTTP/1.1 400"));
                }
                send(
                    address,
                    "/callback?code=new&state=fedcba9876543210fedcba9876543210",
                )
                .await;
                assert!(tokio::time::timeout(Duration::from_secs(1), new_rx)
                    .await
                    .unwrap()
                    .unwrap()
                    .contains("code=new"));
                assert!(old_rx.try_recv().is_err());
                server.cancel().await;
                drop(_idle);
                let rebound = server
                    .start(&address.to_string(), STATE.into(), |_| {})
                    .await
                    .unwrap();
                assert_eq!(rebound, address);
                server.cancel().await;
            }
        });
    }
}
