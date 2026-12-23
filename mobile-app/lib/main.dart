import 'package:flutter/material.dart';

import 'api/client.dart';
import 'app_state.dart';
import 'config.dart';
import 'navigation.dart';
import 'preview/preview_controller.dart';
import 'screens/shell.dart';
import 'theme.dart';
import 'widgets/common.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final config = await AppConfig.load();
  final state = AppState(config, ApiClient(base: config.apiBase, apiKey: config.apiKey));
  PreviewController(state).start();
  runApp(StoreApp(state: state));
  state.start();
}

class StoreApp extends StatelessWidget {
  final AppState state;
  const StoreApp({super.key, required this.state});

  @override
  Widget build(BuildContext context) {
    return AppScope(
      state: state,
      child: ListenableBuilder(
        listenable: state,
        builder: (context, _) {
          final colors = state.activeColors;
          return MaterialApp(
            title: state.appName,
            debugShowCheckedModeBanner: false,
            navigatorKey: navigatorKey,
            navigatorObservers: [slugObserver],
            theme: buildTheme(colors, Brightness.light),
            darkTheme: buildTheme(colors, Brightness.dark),
            themeMode: ThemeMode.system,
            home: const _Root(),
          );
        },
      ),
    );
  }
}

class _Root extends StatelessWidget {
  const _Root();

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    if (!state.config.isConfigured) {
      return const Scaffold(
        body: MessageView(
          icon: Icons.link_off,
          title: 'App not connected',
          message: 'Add the website address and API key to assets/app_config.json (or pass --dart-define=API_BASE=… --dart-define=API_KEY=…).',
        ),
      );
    }
    if (state.loading && state.screens.isEmpty) {
      return Scaffold(
        body: Center(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            if (state.icon != null) NetImage(state.icon, width: 72, height: 72, radius: BorderRadius.circular(16)),
            const SizedBox(height: 20),
            const CircularProgressIndicator(),
          ]),
        ),
      );
    }
    if (state.loadError != null && state.screens.isEmpty) {
      return Scaffold(body: ErrorView(error: ApiException(state.loadError!), onRetry: state.start));
    }
    return const Shell();
  }
}
