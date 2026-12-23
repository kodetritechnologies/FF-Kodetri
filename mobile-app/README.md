# Store app

Server-driven store app for websites built with Standalone. Admins design the screens in the
admin panel; the app draws them and adds native shopping flows on top of the store API.

## Configuration

- Android/iOS: `assets/app_config.json` → `{"api_base", "api_key", "app_name", "version", "colors": {"light": {...}, "dark": {...}}}`.
- Web (admin live preview): `window.APP_CONFIG` injected into `index.html` (same shape), falling back to the asset.
- Local work: `flutter run --dart-define=API_BASE=http://localhost:3313 --dart-define=API_KEY=<key>`.

## Live preview (web in an iframe)

The app posts `{type: "mobile-ready"}` to the parent, then follows `mobile-route` and
`mobile-preview` messages; preview sections are filled through `POST /api/v1/mobile/preview`.
