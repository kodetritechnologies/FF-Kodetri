import 'package:flutter/material.dart';

import '../api/client.dart';
import '../api/json.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../preview/bridge.dart' as bridge;
import 'webview_screen.dart';

enum PaymentOutcome { notNeeded, paid, pending, cancelled, failed }

/// Takes the buyer through an online payment from checkout/place or orders/:number/pay.
Future<PaymentOutcome> runPayment(BuildContext context, {required String orderId, required Object? payment}) async {
  final state = AppScope.read(context);
  final pay = asMap(payment);
  final kind = asStr(pay['kind']);
  if (pay.isEmpty || kind.isEmpty) return PaymentOutcome.notNeeded;

  if (kind == 'redirect') {
    final url = asStr(pay['url']);
    if (url.isEmpty) return PaymentOutcome.failed;
    if (bridge.kWebBridge) {
      bridge.openInBrowser(url);
      return PaymentOutcome.pending;
    }
    final done = await pushScreen<bool>(
      'payment',
      WebViewScreen(
        url: url,
        title: 'Payment',
        finishWhen: (address) {
          final uri = Uri.tryParse(address);
          if (uri == null) return false;
          return uri.path.contains('/account/orders');
        },
      ),
    );
    return done == true ? PaymentOutcome.paid : PaymentOutcome.pending;
  }

  if (kind == 'razorpay') {
    if (bridge.kWebBridge) return PaymentOutcome.pending;
    final customer = state.customer ?? const {};
    final result = await pushScreen<Map<String, dynamic>>(
      'payment',
      RazorpayScreen(
        payment: pay,
        storeName: state.appName,
        baseUrl: state.config.apiBase.isEmpty ? 'https://checkout.razorpay.com' : state.config.apiBase,
        prefill: {
          'name': asStr(customer['name']),
          'email': asStr(customer['email']),
          'contact': asStr(customer['phone']),
        },
      ),
    );
    if (result == null) return PaymentOutcome.cancelled;
    if (asStr(result['status']) == 'error') return PaymentOutcome.failed;
    try {
      await state.api.post('checkout/razorpay', {
        'order_id': orderId,
        'razorpay_order_id': asStr(result['razorpay_order_id']),
        'razorpay_payment_id': asStr(result['razorpay_payment_id']),
        'razorpay_signature': asStr(result['razorpay_signature']),
      });
      return PaymentOutcome.paid;
    } on ApiException catch (_) {
      return PaymentOutcome.failed;
    }
  }
  return PaymentOutcome.pending;
}
