import 'package:flutter/material.dart';

import '../api/client.dart';
import '../api/json.dart';
import '../app_state.dart';
import '../widgets/common.dart';
import 'basic_sections.dart';

/// The Form Builder widget: loads the form from form_url and draws it.
class FormBuilderSection extends StatelessWidget {
  final Map<String, dynamic> c;
  const FormBuilderSection(this.c, {super.key});

  @override
  Widget build(BuildContext context) {
    final slug = asStr(asMap(c['form_id'])['value']);
    final url = asStrOrNull(c['form_url']);
    if (slug.isEmpty && url == null) return const SizedBox.shrink();
    final api = AppScope.read(context).api;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Loader<Map<String, dynamic>>(
        reloadKey: '$slug|$url',
        loading: const LoadingView(padding: 24),
        load: () async => asMap(url != null ? await api.getUrl(url) : await api.get('forms/$slug')),
        builder: (context, form, _) => FormView(form: form, title: asStrOrNull(c['title'])),
      ),
    );
  }
}

/// Draws a form from GET /api/v1/forms/:slug and sends it to /submit as JSON.
class FormView extends StatefulWidget {
  final Map<String, dynamic> form;
  final String? title;
  const FormView({super.key, required this.form, this.title});

  @override
  State<FormView> createState() => _FormViewState();
}

class _FormViewState extends State<FormView> {
  final _key = GlobalKey<FormState>();
  final Map<String, dynamic> _values = {};
  final Map<String, String> _serverErrors = {};
  bool _sending = false;
  String? _done;

  List<Map<String, dynamic>> get _fields => [
        for (final row in asMapList(widget.form['rows']))
          for (final column in asMapList(row['columns'])) ...asMapList(column['fields']),
      ];

  @override
  void initState() {
    super.initState();
    for (final field in _fields) {
      final name = asStr(field['name']);
      final type = asStr(field['type']);
      if (name.isEmpty) continue;
      if (type == 'checkbox') {
        _values[name] = <String>[];
      } else if (field['value'] != null && field['value'] is! Map && field['value'] is! List) {
        _values[name] = asStr(field['value']);
      }
    }
  }

  Future<void> _submit() async {
    _serverErrors.clear();
    if (!(_key.currentState?.validate() ?? false)) return;
    _key.currentState?.save();
    setState(() => _sending = true);
    final state = AppScope.read(context);
    try {
      final data = asMap(await state.api.post('forms/${asStr(widget.form['slug'])}/submit', _values));
      setState(() => _done = asStrOrNull(data['message']) ?? asStrOrNull(widget.form['success_message']) ?? 'Thank you! Your answers were sent.');
    } on ApiException catch (error) {
      if (mounted) showMessage(context, error.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final title = widget.title ?? asStr(widget.form['name']);
    if (_done != null) {
      return Card(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            children: [
              Icon(Icons.check_circle, color: Colors.green.shade600, size: 44),
              const SizedBox(height: 10),
              HtmlBlock(_done!, padding: EdgeInsets.zero),
              TextButton(
                onPressed: () => setState(() {
                  _done = null;
                  _values.updateAll((key, value) => value is List ? <String>[] : '');
                }),
                child: const Text('Send another'),
              ),
            ],
          ),
        ),
      );
    }
    final hideLabels = asBool(widget.form['hide_labels']);
    String submitLabel = 'Submit';
    final children = <Widget>[];
    for (final field in _fields) {
      if (asStr(field['type']) == 'submit') {
        submitLabel = asStrOrNull(field['label']) ?? submitLabel;
        continue;
      }
      final widgetField = _field(field, hideLabels);
      if (widgetField != null) children.add(Padding(padding: const EdgeInsets.only(bottom: 12), child: widgetField));
    }
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _key,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (title.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(title, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700))),
              ...children,
              FilledButton(
                onPressed: _sending ? null : _submit,
                child: _sending ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : Text(submitLabel),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String? _required(Map<String, dynamic> field, Object? value) {
    if (!asBool(field['required'])) return null;
    final empty = value == null || (value is String && value.trim().isEmpty) || (value is List && value.isEmpty);
    return empty ? '${asStrOrNull(field['label']) ?? 'This field'} is required.' : null;
  }

  Widget? _field(Map<String, dynamic> field, bool hideLabels) {
    final theme = Theme.of(context);
    final type = asStr(field['type']);
    final name = asStr(field['name']);
    final label = asStr(field['label']) + (asBool(field['required']) ? ' *' : '');
    final hint = asStrOrNull(field['placeholder']);
    final options = asMapList(field['options']).map((o) => (label: asStr(o['label'], asStr(o['value'])), value: asStr(o['value'], asStr(o['label'])))).toList();
    InputDecoration decoration() => InputDecoration(labelText: hideLabels ? null : label, hintText: hint ?? (hideLabels ? label : null));

    switch (type) {
      case 'header':
      case 'paragraph':
        final content = asStr(field['content'], asStr(field['label']));
        if (content.isEmpty) return null;
        return type == 'header'
            ? Text(content.replaceAll(RegExp(r'<[^>]*>'), ''), style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600))
            : HtmlBlock(content, padding: EdgeInsets.zero);
      case 'hidden':
        return null;
      case 'fileupload':
      case 'image':
      case 'captcha':
        return Text('${asStr(field['label'])}: please use the website for this field.', style: theme.textTheme.bodySmall);
      case 'price':
      case 'total':
        return Text(asStr(field['label']), style: theme.textTheme.bodyMedium);
      case 'select':
      case 'autocomplete':
        return DropdownButtonFormField<String>(
          initialValue: asStrOrNull(_values[name]),
          isExpanded: true,
          decoration: decoration(),
          items: [for (final o in options) DropdownMenuItem(value: o.value, child: Text(o.label))],
          onChanged: (value) => _values[name] = value ?? '',
          validator: (value) => _required(field, value),
        );
      case 'radio':
        return FormField<String>(
          initialValue: asStrOrNull(_values[name]),
          validator: (value) => _required(field, value),
          builder: (state) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (!hideLabels) Text(label, style: theme.textTheme.bodyMedium),
              RadioGroup<String>(
                groupValue: state.value,
                onChanged: (value) {
                  state.didChange(value);
                  _values[name] = value ?? '';
                },
                child: Column(children: [for (final o in options) RadioListTile<String>(value: o.value, title: Text(o.label), contentPadding: EdgeInsets.zero, dense: true)]),
              ),
              if (state.hasError) Text(state.errorText!, style: TextStyle(color: theme.colorScheme.error, fontSize: 12)),
            ],
          ),
        );
      case 'checkbox':
        return FormField<List<String>>(
          initialValue: List<String>.from(asList(_values[name]).map((e) => asStr(e))),
          validator: (value) => _required(field, value),
          builder: (state) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (!hideLabels) Text(label, style: theme.textTheme.bodyMedium),
              for (final o in options)
                CheckboxListTile(
                  value: state.value?.contains(o.value) ?? false,
                  title: Text(o.label),
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  onChanged: (checked) {
                    final next = [...?state.value];
                    checked == true ? next.add(o.value) : next.remove(o.value);
                    state.didChange(next);
                    _values[name] = next;
                  },
                ),
              if (state.hasError) Text(state.errorText!, style: TextStyle(color: theme.colorScheme.error, fontSize: 12)),
            ],
          ),
        );
      case 'date':
      case 'time':
      case 'datetime-local':
        return _DateField(
          type: type,
          decoration: decoration(),
          initial: asStr(_values[name]),
          validator: (value) => _required(field, value),
          onChanged: (value) => _values[name] = value,
        );
      default:
        final keyboard = switch (type) {
          'number' => TextInputType.number,
          'email' => TextInputType.emailAddress,
          'tel' => TextInputType.phone,
          'url' => TextInputType.url,
          'textarea' => TextInputType.multiline,
          _ => TextInputType.text,
        };
        return TextFormField(
          initialValue: asStr(_values[name]),
          decoration: decoration(),
          keyboardType: keyboard,
          obscureText: type == 'password',
          minLines: type == 'textarea' ? asInt(field['rows'], 3).clamp(2, 10) : 1,
          maxLines: type == 'textarea' ? 10 : 1,
          onChanged: (value) => _values[name] = value,
          validator: (value) {
            final missing = _required(field, value);
            if (missing != null) return missing;
            final text = value?.trim() ?? '';
            if (text.isEmpty) return null;
            if (type == 'email' && !RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(text)) return 'Please enter a valid email address.';
            if (type == 'number' && double.tryParse(text) == null) return 'Please enter a number.';
            return null;
          },
        );
    }
  }
}

class _DateField extends StatefulWidget {
  final String type;
  final InputDecoration decoration;
  final String initial;
  final FormFieldValidator<String> validator;
  final ValueChanged<String> onChanged;

  const _DateField({required this.type, required this.decoration, required this.initial, required this.validator, required this.onChanged});

  @override
  State<_DateField> createState() => _DateFieldState();
}

class _DateFieldState extends State<_DateField> {
  late final TextEditingController _controller = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  String _two(int n) => n.toString().padLeft(2, '0');

  Future<void> _pick() async {
    DateTime? date;
    TimeOfDay? time;
    if (widget.type != 'time') {
      date = await showDatePicker(context: context, firstDate: DateTime(1900), lastDate: DateTime(2100), initialDate: DateTime.now());
      if (date == null) return;
    }
    if (widget.type != 'date' && mounted) {
      time = await showTimePicker(context: context, initialTime: TimeOfDay.now());
      if (time == null) return;
    }
    final dateText = date == null ? '' : '${date.year}-${_two(date.month)}-${_two(date.day)}';
    final timeText = time == null ? '' : '${_two(time.hour)}:${_two(time.minute)}';
    final value = widget.type == 'datetime-local' ? '${dateText}T$timeText' : (widget.type == 'time' ? timeText : dateText);
    _controller.text = value;
    widget.onChanged(value);
  }

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: _controller,
        readOnly: true,
        decoration: widget.decoration.copyWith(suffixIcon: Icon(widget.type == 'time' ? Icons.schedule : Icons.calendar_today_outlined)),
        onTap: _pick,
        validator: widget.validator,
      );
}
