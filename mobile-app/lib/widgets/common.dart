import 'package:flutter/material.dart';

import '../api/client.dart';

/// A network image with a soft placeholder while loading and on errors.
class NetImage extends StatelessWidget {
  final String? url;
  final BoxFit fit;
  final double? width;
  final double? height;
  final BorderRadius? radius;
  final IconData icon;

  const NetImage(this.url, {super.key, this.fit = BoxFit.cover, this.width, this.height, this.radius, this.icon = Icons.image_outlined});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    Widget placeholder([bool broken = false]) => Container(
          width: width,
          height: height,
          color: scheme.surfaceContainerHighest,
          alignment: Alignment.center,
          child: Icon(broken ? Icons.broken_image_outlined : icon, color: scheme.onSurfaceVariant.withValues(alpha: 0.6)),
        );
    final source = url;
    Widget child;
    if (source == null || source.isEmpty) {
      child = placeholder();
    } else {
      child = Image.network(
        source,
        fit: fit,
        width: width,
        height: height,
        errorBuilder: (_, _, _) => placeholder(true),
        loadingBuilder: (context, image, progress) => progress == null ? image : placeholder(),
      );
    }
    return radius == null ? child : ClipRRect(borderRadius: radius!, child: child);
  }
}

class LoadingView extends StatelessWidget {
  final double padding;
  const LoadingView({super.key, this.padding = 48});

  @override
  Widget build(BuildContext context) => Padding(padding: EdgeInsets.all(padding), child: const Center(child: CircularProgressIndicator()));
}

class MessageView extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? message;
  final String? actionLabel;
  final VoidCallback? onAction;

  const MessageView({super.key, required this.icon, required this.title, this.message, this.actionLabel, this.onAction});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 40),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(color: theme.colorScheme.primary.withValues(alpha: 0.1), shape: BoxShape.circle),
              child: Icon(icon, size: 36, color: theme.colorScheme.primary),
            ),
            const SizedBox(height: 16),
            Text(title, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600), textAlign: TextAlign.center),
            if (message != null && message!.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(message!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant), textAlign: TextAlign.center),
            ],
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 18),
              FilledButton.tonal(onPressed: onAction, child: Text(actionLabel!)),
            ],
          ],
        ),
      ),
    );
  }
}

class ErrorView extends StatelessWidget {
  final Object error;
  final VoidCallback? onRetry;
  const ErrorView({super.key, required this.error, this.onRetry});

  @override
  Widget build(BuildContext context) => MessageView(
        icon: Icons.cloud_off_outlined,
        title: 'Something went wrong',
        message: error is ApiException ? error.toString() : 'Please try again.',
        actionLabel: onRetry == null ? null : 'Try again',
        onAction: onRetry,
      );
}

/// Loads data once and draws loading, error (with retry) and success states.
class Loader<T> extends StatefulWidget {
  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;
  final Widget? loading;
  final Object? reloadKey;

  const Loader({super.key, required this.load, required this.builder, this.loading, this.reloadKey});

  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  T? _data;
  Object? _error;
  bool _busy = true;

  @override
  void initState() {
    super.initState();
    _run();
  }

  @override
  void didUpdateWidget(covariant Loader<T> oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.reloadKey != widget.reloadKey) _run();
  }

  Future<void> _run() async {
    setState(() {
      _busy = _data == null;
      _error = null;
    });
    try {
      final data = await widget.load();
      if (!mounted) return;
      setState(() {
        _data = data;
        _busy = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error;
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_busy) return widget.loading ?? const LoadingView();
    if (_error != null && _data == null) return ErrorView(error: _error!, onRetry: _run);
    return widget.builder(context, _data as T, _run);
  }
}

class SectionHeading extends StatelessWidget {
  final String title;
  final String? subtitle;
  final String? action;
  final VoidCallback? onAction;
  final EdgeInsets padding;

  const SectionHeading({super.key, required this.title, this.subtitle, this.action, this.onAction, this.padding = const EdgeInsets.fromLTRB(16, 16, 8, 8)});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: padding,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (title.isNotEmpty) Text(title, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                if (subtitle != null && subtitle!.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(subtitle!, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                  ),
              ],
            ),
          ),
          if (action != null && onAction != null) TextButton(onPressed: onAction, child: Text(action!)),
        ],
      ),
    );
  }
}

void showMessage(BuildContext context, Object message) {
  final messenger = ScaffoldMessenger.maybeOf(context);
  messenger?.hideCurrentSnackBar();
  messenger?.showSnackBar(SnackBar(content: Text(message.toString())));
}

/// Runs an action, showing its error as a snack bar. Answers true on success.
Future<bool> guard(BuildContext context, Future<void> Function() action) async {
  try {
    await action();
    return true;
  } catch (error) {
    if (context.mounted) showMessage(context, error is ApiException ? error.message : 'Something went wrong. Please try again.');
    return false;
  }
}
