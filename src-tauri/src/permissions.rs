//! WebView2 asks for the microphone with a browser-style prompt inside the overlay, which covers the
//! panel and takes focus. Pavleur's own pages use the microphone on purpose (voice input, "Me" track,
//! push-to-talk), so the request is allowed for the app's own origin only. Every other permission and
//! every other origin keeps WebView2's default behavior.

#[cfg(windows)]
pub fn allow_own_microphone<R: tauri::Runtime>(window: &tauri::WebviewWindow<R>) {
    let _ = window.with_webview(|wv| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
            COREWEBVIEW2_PERMISSION_STATE_ALLOW,
        };
        use webview2_com::PermissionRequestedEventHandler;

        let Ok(core) = wv.controller().CoreWebView2() else {
            return;
        };
        let handler = PermissionRequestedEventHandler::create(Box::new(|_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
            args.PermissionKind(&mut kind)?;
            let mut uri = windows::core::PWSTR::null();
            args.Uri(&mut uri)?;
            let uri = webview2_com::take_pwstr(uri);
            let own = uri.starts_with("http://tauri.localhost")
                || uri.starts_with("https://tauri.localhost")
                || uri.starts_with("tauri://localhost")
                || uri.starts_with("http://localhost:1420");
            if kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE && own {
                args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)?;
            }
            Ok(())
        }));
        let mut token = 0i64;
        let _ = core.add_PermissionRequested(&handler, &mut token);
    });
}

#[cfg(not(windows))]
pub fn allow_own_microphone<R: tauri::Runtime>(_window: &tauri::WebviewWindow<R>) {}
