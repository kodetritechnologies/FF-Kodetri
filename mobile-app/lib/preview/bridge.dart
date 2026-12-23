/// Platform bridge: the web build talks to the page around it (admin live preview);
/// other platforms get harmless stand-ins.
library;

export 'bridge_stub.dart' if (dart.library.js_interop) 'bridge_web.dart';
