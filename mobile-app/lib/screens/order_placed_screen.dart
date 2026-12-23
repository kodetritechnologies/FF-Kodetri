import 'package:flutter/material.dart';

import '../navigation.dart';
import 'orders_screen.dart';
import 'payment.dart';

class OrderPlacedScreen extends StatelessWidget {
  final String number;
  final PaymentOutcome outcome;
  const OrderPlacedScreen({super.key, required this.number, required this.outcome});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ok = outcome == PaymentOutcome.notNeeded || outcome == PaymentOutcome.paid;
    final (String title, String message) = switch (outcome) {
      PaymentOutcome.paid => ('Payment received', 'Thank you! Your order is confirmed.'),
      PaymentOutcome.notNeeded => ('Order placed', 'Thank you! We will let you know when it ships.'),
      PaymentOutcome.pending => ('Order placed', 'We are waiting for your payment to be confirmed. You can check it in My Orders.'),
      PaymentOutcome.cancelled => ('Payment not finished', 'Your order is saved. You can pay for it from My Orders.'),
      PaymentOutcome.failed => ('Payment failed', 'Your order is saved. You can try paying again from My Orders.'),
    };
    return Scaffold(
      appBar: AppBar(automaticallyImplyLeading: false),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.all(22),
                decoration: BoxDecoration(color: (ok ? Colors.green : Colors.orange).withValues(alpha: 0.12), shape: BoxShape.circle),
                child: Icon(ok ? Icons.check_rounded : Icons.schedule_rounded, size: 56, color: ok ? Colors.green.shade600 : Colors.orange.shade700),
              ),
              const SizedBox(height: 20),
              Text(title, style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700), textAlign: TextAlign.center),
              const SizedBox(height: 8),
              if (number.isNotEmpty) Text('Order #$number', style: theme.textTheme.titleMedium),
              const SizedBox(height: 8),
              Text(message, textAlign: TextAlign.center, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              const SizedBox(height: 28),
              if (number.isNotEmpty)
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () => Navigator.of(context).pushReplacement(screenRoute('orders', OrderDetailScreen(number: number))),
                    child: const Text('View order'),
                  ),
                ),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(onPressed: () => openScreen('home'), child: const Text('Continue shopping')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
