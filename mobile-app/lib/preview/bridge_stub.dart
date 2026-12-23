/// Non-web stand-ins for the browser bridge.
library;

const bool kWebBridge = false;

/// The `window.APP_CONFIG` object injected by the server (web only).
Map<String, dynamic>? readWebConfig() => null;

/// True when running inside an iframe (the admin's live preview).
bool isEmbedded() => false;

void postToParent(Map<String, Object?> message) {}

void listenToParent(void Function(Map<String, dynamic> message) onMessage) {}

/// Opens an address in a new browser tab. Returns false when not possible here.
bool openInBrowser(String url) => false;
