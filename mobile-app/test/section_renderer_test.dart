import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:store_app/api/client.dart';
import 'package:store_app/app_state.dart';
import 'package:store_app/config.dart';
import 'package:store_app/sections/section_renderer.dart';

final sampleSections = <Map<String, dynamic>>[
  {'id': 'spacer_1', 'type': 'spacer', 'visible': true, 'content_json': {'height': 24}},
  {
    'id': 'text_1',
    'type': 'text_block',
    'visible': true,
    'content_json': {'text': 'Welcome to our shop', 'size': 22, 'weight': 'bold', 'alignment': 'center', 'color': '#123456'},
  },
  {'id': 'divider_1', 'type': 'divider', 'visible': true, 'content_json': {'color': '#CCCCCC', 'thickness': 2, 'indent': 8, 'gap': 4}},
  {
    'id': 'faq_1',
    'type': 'faq',
    'visible': true,
    'content_json': {
      'show_title': true,
      'title': 'Questions',
      'faqs': [
        {'question': 'Do you ship?', 'answer': '<p>Yes, everywhere.</p>'},
      ],
    },
  },
  {
    'id': 'badges_1',
    'type': 'trust_badges',
    'visible': true,
    'content_json': {
      'eyebrow': 'Why us',
      'title': 'Shop with confidence',
      'no_of_columns': 2,
      'cards': [
        {'image': null, 'heading': 'Free returns', 'text': 'Within 30 days', 'footer': ''},
      ],
    },
  },
  {'id': 'hidden_1', 'type': 'text_block', 'visible': false, 'content_json': {'text': 'Hidden text'}},
  {'id': 'broken_1', 'type': 'text_block', 'visible': true, 'content_json': {'text': 'Broken text', 'error': true}},
  {'id': 'mystery_1', 'type': 'hologram', 'visible': true, 'content_json': {'text': 'Unknown widget'}},
  {'id': 'garbage', 'type': 'text_block', 'visible': true, 'content_json': 'not an object'},
];

void main() {
  testWidgets('section renderer draws known widgets and skips hidden, broken and unknown ones', (tester) async {
    final config = AppConfig.fromJson(const {});
    final state = AppState(config, ApiClient(base: '', apiKey: ''));
    await tester.pumpWidget(
      AppScope(
        state: state,
        child: MaterialApp(
          home: Scaffold(body: SingleChildScrollView(child: SectionList(sections: sampleSections))),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Welcome to our shop'), findsOneWidget);
    expect(find.text('Questions'), findsOneWidget);
    expect(find.text('Do you ship?'), findsOneWidget);
    expect(find.text('Shop with confidence'), findsOneWidget);
    expect(find.text('WHY US'), findsOneWidget);
    expect(find.text('Free returns'), findsOneWidget);
    expect(find.text('Hidden text'), findsNothing);
    expect(find.text('Broken text'), findsNothing);
    expect(find.text('Unknown widget'), findsNothing);

    final text = tester.widget<Text>(find.text('Welcome to our shop'));
    expect(text.style?.fontSize, 22);
    expect(text.style?.fontWeight, FontWeight.bold);
    expect(text.textAlign, TextAlign.center);

    await tester.tap(find.text('Do you ship?'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Yes, everywhere.', findRichText: true), findsOneWidget);
  });

  test('colours fall back to defaults for missing keys', () {
    final colors = AppColors.fromJson({
      'light': {'primary': '#112233'},
    });
    expect(colors.light['primary'], const Color(0xFF112233));
    expect(colors.light['background'], const Color(0xFFFFFFFF));
    expect(colors.dark['primary'], const Color(0xFFF59A3D));
  });
}
