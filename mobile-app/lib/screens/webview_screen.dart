import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../api/json.dart';
import '../preview/bridge.dart' as bridge;
import '../widgets/common.dart';

/// A web page inside the app. When [finishWhen] matches the address, the screen closes with true.
class WebViewScreen extends StatefulWidget {
  final String url;
  final String? title;
  final bool Function(String url)? finishWhen;

  const WebViewScreen({super.key, required this.url, this.title, this.finishWhen});

  @override
  State<WebViewScreen> createState() => _WebViewScreenState();
}

class _WebViewScreenState extends State<WebViewScreen> {
  WebViewController? _controller;
  int _progress = 0;
  bool _finished = false;
  String? _failed;

  @override
  void initState() {
    super.initState();
    if (bridge.kWebBridge) return;
    final controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(NavigationDelegate(
        onProgress: (value) => mounted ? setState(() => _progress = value) : null,
        onNavigationRequest: (request) => _check(request.url) ? NavigationDecision.prevent : NavigationDecision.navigate,
        onUrlChange: (change) => _check(change.url ?? ''),
        onPageFinished: (url) => _check(url),
        onWebResourceError: (error) {
          if (error.isForMainFrame == true && mounted) setState(() => _failed = error.description);
        },
      ));
    _controller = controller;
    controller.loadRequest(Uri.parse(widget.url)).catchError((Object _) {
      if (mounted) setState(() => _failed = 'This page could not be opened.');
    });
  }

  bool _check(String url) {
    final finish = widget.finishWhen;
    if (finish == null || _finished || url.isEmpty || !finish(url)) return false;
    _finished = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) Navigator.of(context).pop(true);
    });
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.title ?? Uri.tryParse(widget.url)?.host ?? ''),
        actions: [if (controller != null) IconButton(icon: const Icon(Icons.refresh), onPressed: () => controller.reload())],
        bottom: _progress > 0 && _progress < 100
            ? PreferredSize(preferredSize: const Size.fromHeight(2), child: LinearProgressIndicator(value: _progress / 100, minHeight: 2))
            : null,
      ),
      body: controller == null
          ? MessageView(
              icon: Icons.open_in_new,
              title: 'Open in browser',
              message: widget.url,
              actionLabel: 'Open',
              onAction: () => bridge.openInBrowser(widget.url),
            )
          : _failed != null
              ? MessageView(
                  icon: Icons.wifi_off,
                  title: 'Page not available',
                  message: _failed,
                  actionLabel: 'Try again',
                  onAction: () {
                    setState(() => _failed = null);
                    controller.loadRequest(Uri.parse(widget.url));
                  },
                )
              : WebViewWidget(controller: controller),
    );
  }
}

/// Razorpay checkout in a web view. Closes with the payment ids, or null when cancelled.
class RazorpayScreen extends StatefulWidget {
  final Map<String, dynamic> payment;
  final String storeName;
  final Map<String, String> prefill;
  final String baseUrl;

  const RazorpayScreen({super.key, required this.payment, required this.storeName, required this.prefill, required this.baseUrl});

  @override
  State<RazorpayScreen> createState() => _RazorpayScreenState();
}

class _RazorpayScreenState extends State<RazorpayScreen> {
  late final WebViewController _controller;
  bool _closed = false;

  String get _html {
    final options = {
      'key': asStr(widget.payment['key']),
      'amount': asInt(widget.payment['amount']),
      'currency': asStr(widget.payment['currency'], 'INR'),
      'order_id': asStr(widget.payment['orderId']),
      'name': widget.storeName,
      'prefill': widget.prefill,
    };
    return '''<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;color:#555}</style></head>
<body><p id="msg">Opening secure payment…</p>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
(function(){
  function send(data){ try { PayResult.postMessage(JSON.stringify(data)); } catch(e) {} }
  if (typeof Razorpay === 'undefined') { send({status:'error', message:'Payment could not be loaded.'}); return; }
  var options = ${jsonEncode(options)};
  options.handler = function(r){ send({status:'paid', razorpay_order_id:r.razorpay_order_id, razorpay_payment_id:r.razorpay_payment_id, razorpay_signature:r.razorpay_signature}); };
  options.modal = { ondismiss: function(){ send({status:'cancelled'}); } };
  var rzp = new Razorpay(options);
  rzp.on('payment.failed', function(r){ send({status:'failed', message:(r && r.error && r.error.description) || 'Payment failed.'}); });
  rzp.open();
})();
</script></body></html>''';
  }

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel('PayResult', onMessageReceived: (message) {
        Map<String, dynamic> data;
        try {
          data = asMap(jsonDecode(message.message));
        } catch (_) {
          return;
        }
        final status = asStr(data['status']);
        if (status == 'failed') {
          if (mounted) showMessage(context, asStr(data['message'], 'Payment failed.'));
          return;
        }
        _close(status == 'paid' ? data : (status == 'error' ? {'status': 'error', 'message': data['message']} : null));
      })
      ..loadHtmlString(_html, baseUrl: widget.baseUrl);
  }

  void _close(Map<String, dynamic>? result) {
    if (_closed || !mounted) return;
    _closed = true;
    Navigator.of(context).pop(result);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Payment'), leading: IconButton(icon: const Icon(Icons.close), onPressed: () => _close(null))),
        body: WebViewWidget(controller: _controller),
      );
}
