import 'package:flutter/material.dart';

import '../api/json.dart';
import '../app_state.dart';
import '../sections/form_section.dart';
import '../widgets/common.dart';

/// A Form Builder form on its own screen.
class FormScreen extends StatelessWidget {
  final String slug;
  final String? title;
  const FormScreen({super.key, required this.slug, this.title});

  @override
  Widget build(BuildContext context) {
    final api = AppScope.read(context).api;
    return Scaffold(
      appBar: AppBar(title: Text(title ?? 'Form')),
      body: Loader<Map<String, dynamic>>(
        load: () async => asMap(await api.get('forms/${Uri.encodeComponent(slug)}')),
        builder: (context, form, _) => ListView(padding: const EdgeInsets.all(16), children: [FormView(form: form)]),
      ),
    );
  }
}
