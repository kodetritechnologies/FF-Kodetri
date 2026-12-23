import 'package:flutter/material.dart';

import '../api/client.dart';
import '../api/json.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../widgets/common.dart';
import 'addresses_screen.dart';
import 'screen_sections.dart';

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  int _refresh = 0;

  Future<void> _signOut() async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Sign out?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Stay')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Sign out')),
        ],
      ),
    );
    if (sure == true && mounted) await AppScope.read(context).signOut();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final theme = Theme.of(context);
    final customer = state.customer;
    final pages = state.screens.where((s) => !s.builtin).toList();
    Widget tile(IconData icon, String title, VoidCallback onTap, {String? trailing}) => ListTile(
          leading: Icon(icon),
          title: Text(title),
          trailing: Row(mainAxisSize: MainAxisSize.min, children: [
            if (trailing != null) Text(trailing, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
            const Icon(Icons.chevron_right),
          ]),
          onTap: onTap,
        );
    Widget group(List<Widget> tiles) => Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          child: Card(child: Column(children: [for (var i = 0; i < tiles.length; i++) ...[if (i > 0) const Divider(height: 1, indent: 56), tiles[i]]])),
        );
    return Scaffold(
      appBar: AppBar(title: Text(state.store ? 'Account' : 'More')),
      body: RefreshIndicator(
        onRefresh: () async {
          setState(() => _refresh++);
          await state.refreshStore();
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            ScreenSections(slug: 'account', refresh: _refresh),
            if (state.store && customer == null)
              Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 12), child: SignInPrompt(message: 'Sign in to see your orders, wishlist and addresses.', card: true)),
            if (state.store && customer != null) ...[
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(children: [
                      CircleAvatar(
                        radius: 28,
                        backgroundColor: theme.colorScheme.primary,
                        child: Text(
                          asStr(customer['name']).trim().isEmpty ? '?' : asStr(customer['name']).trim()[0].toUpperCase(),
                          style: TextStyle(color: theme.colorScheme.onPrimary, fontSize: 22, fontWeight: FontWeight.w700),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(asStr(customer['name'], 'Hello!'), style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                          if (asStr(customer['email']).isNotEmpty) Text(asStr(customer['email']), style: theme.textTheme.bodySmall),
                          if (asStr(customer['phone']).isNotEmpty) Text(asStr(customer['phone']), style: theme.textTheme.bodySmall),
                        ]),
                      ),
                      IconButton(tooltip: 'Edit profile', icon: const Icon(Icons.edit_outlined), onPressed: () => pushScreen('account', const ProfileScreen())),
                    ]),
                  ),
                ),
              ),
              group([
                tile(Icons.receipt_long_outlined, 'My Orders', () => openScreen('orders')),
                tile(Icons.favorite_border, 'Wishlist', () => openScreen('wishlist')),
                tile(Icons.location_on_outlined, 'Addresses', () => pushScreen('account', const AddressesScreen())),
                tile(Icons.account_balance_wallet_outlined, 'Wallet', () => pushScreen('account', const WalletScreen()), trailing: state.money(asDouble(customer['wallet']))),
                tile(Icons.person_outline, 'Edit profile', () => pushScreen('account', const ProfileScreen())),
              ]),
            ],
            group([
              if (state.store && !tabSlugs(state).contains('blogs')) tile(Icons.article_outlined, 'Blog', () => openScreen('blogs')),
              if (state.store) tile(Icons.storefront_outlined, 'Shop all products', () => openScreen('shop')),
              for (final page in pages) tile(Icons.web_asset, page.name.isEmpty ? page.slug : page.name, () => openScreen(page.slug, title: page.name)),
              ListTile(leading: const Icon(Icons.info_outline), title: Text(state.appName), subtitle: Text('Version ${state.config.version}')),
            ]),
            if (state.store && customer != null)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: OutlinedButton.icon(onPressed: _signOut, icon: const Icon(Icons.logout), label: const Text('Sign out')),
              ),
          ],
        ),
      ),
    );
  }
}

/// A short "please sign in" block with sign-in and register buttons.
class SignInPrompt extends StatelessWidget {
  final String message;
  final bool card;
  final VoidCallback? onSignedIn;
  const SignInPrompt({super.key, required this.message, this.card = false, this.onSignedIn});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final body = Padding(
      padding: const EdgeInsets.all(20),
      child: Column(children: [
        Icon(Icons.lock_person_outlined, size: 40, color: theme.colorScheme.primary),
        const SizedBox(height: 10),
        Text(message, textAlign: TextAlign.center, style: theme.textTheme.bodyLarge),
        const SizedBox(height: 16),
        Row(children: [
          Expanded(
            child: OutlinedButton(
              onPressed: () async {
                final ok = await pushScreen<bool>('account', const RegisterScreen());
                if (ok == true) onSignedIn?.call();
              },
              child: const Text('Create account'),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: FilledButton(
              onPressed: () async {
                final ok = await pushScreen<bool>('account', const SignInScreen());
                if (ok == true) onSignedIn?.call();
              },
              child: const Text('Sign in'),
            ),
          ),
        ]),
      ]),
    );
    return card ? Card(child: body) : Padding(padding: const EdgeInsets.all(16), child: body);
  }
}

/// Sign in with a password or a one-time code, depending on the store's setting.
class SignInScreen extends StatefulWidget {
  final String? reason;
  final String? codeFor;
  const SignInScreen({super.key, this.reason, this.codeFor});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _who = TextEditingController();
  final _password = TextEditingController();
  final _code = TextEditingController();
  bool _codeSent = false;
  bool _busy = false;
  bool _hide = true;

  @override
  void initState() {
    super.initState();
    if (widget.codeFor != null) {
      _who.text = widget.codeFor!;
      _codeSent = true;
    }
  }

  @override
  void dispose() {
    _who.dispose();
    _password.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function(AppState state) action) async {
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    final state = AppScope.read(context);
    try {
      await action(state);
    } on ApiException catch (error) {
      if (mounted) showMessage(context, error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _done(AppState state) {
    if (!mounted) return;
    showMessage(context, 'Welcome${state.customer == null ? '' : ', ${asStr(state.customer!['name']).split(' ').first}'}!');
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final theme = Theme.of(context);
    final usesCode = state.authMethod != 'email_password' || widget.codeFor != null;
    final mobile = state.authMethod == 'mobile_otp';
    final whoLabel = mobile ? 'Mobile number' : (usesCode ? 'Email address' : 'Email address or mobile');
    return Scaffold(
      appBar: AppBar(title: const Text('Sign in')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text('Welcome back', style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          Text(widget.reason ?? 'Sign in to ${state.appName}.', style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
          const SizedBox(height: 24),
          TextField(
            controller: _who,
            enabled: !_codeSent,
            keyboardType: mobile ? TextInputType.phone : TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email, AutofillHints.telephoneNumber],
            decoration: InputDecoration(labelText: whoLabel, prefixIcon: Icon(mobile ? Icons.phone_outlined : Icons.alternate_email)),
          ),
          const SizedBox(height: 12),
          if (!usesCode) ...[
            TextField(
              controller: _password,
              obscureText: _hide,
              autofillHints: const [AutofillHints.password],
              decoration: InputDecoration(
                labelText: 'Password',
                prefixIcon: const Icon(Icons.lock_outline),
                suffixIcon: IconButton(icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined), onPressed: () => setState(() => _hide = !_hide)),
              ),
              onSubmitted: (_) => _signInPassword(),
            ),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(onPressed: () => pushScreen('account', ForgotPasswordScreen(email: _who.text.trim())), child: const Text('Forgot password?')),
            ),
            const SizedBox(height: 8),
            FilledButton(onPressed: _busy ? null : _signInPassword, child: _busy ? const _Spinner() : const Text('Sign in')),
          ] else if (!_codeSent) ...[
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _run((state) async {
                        final data = asMap(await state.api.post('auth/code', {'who': _who.text.trim()}));
                        if (!mounted) return;
                        setState(() => _codeSent = true);
                        showMessage(this.context, asStr(data['message'], 'We sent you a code.'));
                      }),
              child: _busy ? const _Spinner() : const Text('Send code'),
            ),
          ] else ...[
            TextField(
              controller: _code,
              keyboardType: TextInputType.number,
              maxLength: 6,
              decoration: const InputDecoration(labelText: '6-digit code', prefixIcon: Icon(Icons.pin_outlined), counterText: ''),
              onSubmitted: (_) => _verify(),
            ),
            const SizedBox(height: 12),
            FilledButton(onPressed: _busy ? null : _verify, child: _busy ? const _Spinner() : const Text('Verify and sign in')),
            TextButton(onPressed: _busy ? null : () => setState(() => _codeSent = false), child: const Text('Use a different address')),
          ],
          const SizedBox(height: 24),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            const Text('New here?'),
            TextButton(
              onPressed: () async {
                final ok = await pushScreen<bool>('account', const RegisterScreen());
                if (ok == true && context.mounted) Navigator.of(context).pop(true);
              },
              child: const Text('Create an account'),
            ),
          ]),
        ],
      ),
    );
  }

  void _signInPassword() => _run((state) async {
        final data = await state.api.post('auth/login', {'who': _who.text.trim(), 'password': _password.text});
        await state.signedInWith(data);
        _done(state);
      });

  void _verify() => _run((state) async {
        final data = await state.api.post('auth/verify', {'who': _who.text.trim(), 'code': _code.text.trim()});
        await state.signedInWith(data);
        _done(state);
      });
}

class _Spinner extends StatelessWidget {
  const _Spinner();

  @override
  Widget build(BuildContext context) => const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2));
}

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  bool _marketing = false;
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _password]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() => _busy = true);
    final state = AppScope.read(context);
    try {
      final data = asMap(await state.api.post('auth/register', {
        'name': _name.text.trim(),
        'email': _email.text.trim(),
        'phone': _phone.text.trim(),
        'password': _password.text,
        'marketing': _marketing,
      }));
      if (!mounted) return;
      if (asStr(data['next']) == 'code') {
        showMessage(context, asStr(data['message'], 'We sent you a code.'));
        final ok = await Navigator.of(context).push<bool>(screenRoute('account', SignInScreen(codeFor: asStr(data['who'], _email.text.trim()))));
        if (ok == true && mounted) Navigator.of(context).pop(true);
        return;
      }
      await state.signedInWith(data);
      if (mounted) {
        showMessage(context, 'Your account is ready.');
        Navigator.of(context).pop(true);
      }
    } on ApiException catch (error) {
      if (mounted) showMessage(context, error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final password = state.authMethod == 'email_password';
    final mobile = state.authMethod == 'mobile_otp';
    const gap = SizedBox(height: 12);
    return Scaffold(
      appBar: AppBar(title: const Text('Create account')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            TextFormField(
              controller: _name,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Full name', prefixIcon: Icon(Icons.person_outline)),
              validator: (v) => (v ?? '').trim().isEmpty ? 'Please enter your name.' : null,
            ),
            gap,
            TextFormField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              decoration: InputDecoration(labelText: mobile ? 'Email (optional)' : 'Email', prefixIcon: const Icon(Icons.alternate_email)),
              validator: (v) => !mobile && !(v ?? '').contains('@') ? 'Please enter your email address.' : null,
            ),
            gap,
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: InputDecoration(labelText: mobile ? 'Mobile number' : 'Mobile (optional)', prefixIcon: const Icon(Icons.phone_outlined)),
              validator: (v) => mobile && (v ?? '').trim().isEmpty ? 'Please enter your mobile number.' : null,
            ),
            if (password) ...[
              gap,
              TextFormField(
                controller: _password,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Password', prefixIcon: Icon(Icons.lock_outline), helperText: 'At least 8 characters.'),
                validator: (v) => (v ?? '').length < 8 ? 'Use at least 8 characters.' : null,
              ),
            ],
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: _marketing,
              onChanged: (v) => setState(() => _marketing = v ?? false),
              title: const Text('Send me offers and news'),
            ),
            const SizedBox(height: 8),
            FilledButton(onPressed: _busy ? null : _submit, child: _busy ? const _Spinner() : const Text('Create account')),
          ],
        ),
      ),
    );
  }
}

class ForgotPasswordScreen extends StatefulWidget {
  final String email;
  const ForgotPasswordScreen({super.key, this.email = ''});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  late final _email = TextEditingController(text: widget.email.contains('@') ? widget.email : '');
  bool _busy = false;
  String? _sent;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      final data = asMap(await AppScope.read(context).api.post('auth/forgot', {'email': _email.text.trim()}));
      if (mounted) setState(() => _sent = asStr(data['message'], 'Check your inbox for a link to choose a new password.'));
    } on ApiException catch (error) {
      if (mounted) showMessage(context, error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Forgot password')),
        body: _sent != null
            ? MessageView(icon: Icons.mark_email_read_outlined, title: 'Check your email', message: _sent, actionLabel: 'Back to sign in', onAction: () => Navigator.pop(context))
            : ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  const Text('Enter your email address and we will send you a link to choose a new password.'),
                  const SizedBox(height: 16),
                  TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.alternate_email))),
                  const SizedBox(height: 16),
                  FilledButton(onPressed: _busy ? null : _send, child: _busy ? const _Spinner() : const Text('Send link')),
                ],
              ),
      );
}

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Edit profile')),
      body: Loader<Map<String, dynamic>>(
        load: () async => asMap(await state.api.get('auth/me')),
        builder: (context, profile, _) => _ProfileForm(profile: profile),
      ),
    );
  }
}

class _ProfileForm extends StatefulWidget {
  final Map<String, dynamic> profile;
  const _ProfileForm({required this.profile});

  @override
  State<_ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends State<_ProfileForm> {
  late final _name = TextEditingController(text: asStr(widget.profile['name']));
  late final _phone = TextEditingController(text: asStr(widget.profile['phone']));
  late final _dob = TextEditingController(text: asStr(widget.profile['dateOfBirth']));
  final _current = TextEditingController();
  final _next = TextEditingController();
  late String _gender = asStr(widget.profile['gender']);
  late bool _marketing = asBool(widget.profile['marketing']);
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_name, _phone, _dob, _current, _next]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _busy = true);
    final state = AppScope.read(context);
    try {
      final data = asMap(await state.api.post('auth/me', {
        'name': _name.text.trim(),
        'phone': _phone.text.trim(),
        'gender': _gender,
        'date_of_birth': _dob.text.trim(),
        'marketing': _marketing,
        'current_password': _current.text,
        'new_password': _next.text,
      }));
      await state.refreshStore();
      if (!mounted) return;
      showMessage(context, asStr(data['message'], 'Profile saved.'));
      Navigator.of(context).pop();
    } on ApiException catch (error) {
      if (mounted) showMessage(context, error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickDate() async {
    final initial = DateTime.tryParse(_dob.text) ?? DateTime(2000);
    final date = await showDatePicker(context: context, initialDate: initial, firstDate: DateTime(1900), lastDate: DateTime.now());
    if (date != null) _dob.text = '${date.year}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    const gap = SizedBox(height: 12);
    final passwordStore = AppScope.of(context).authMethod == 'email_password';
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        if (asStr(widget.profile['email']).isNotEmpty) ...[
          TextFormField(initialValue: asStr(widget.profile['email']), enabled: false, decoration: const InputDecoration(labelText: 'Email')),
          gap,
        ],
        TextField(controller: _name, decoration: const InputDecoration(labelText: 'Full name')),
        gap,
        TextField(controller: _phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Mobile')),
        gap,
        DropdownButtonFormField<String>(
          initialValue: const ['male', 'female', 'other'].contains(_gender) ? _gender : '',
          decoration: const InputDecoration(labelText: 'Gender'),
          items: const [
            DropdownMenuItem(value: '', child: Text('Prefer not to say')),
            DropdownMenuItem(value: 'male', child: Text('Male')),
            DropdownMenuItem(value: 'female', child: Text('Female')),
            DropdownMenuItem(value: 'other', child: Text('Other')),
          ],
          onChanged: (v) => _gender = v ?? '',
        ),
        gap,
        TextField(controller: _dob, readOnly: true, onTap: _pickDate, decoration: const InputDecoration(labelText: 'Date of birth', suffixIcon: Icon(Icons.calendar_today_outlined))),
        SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('Send me offers and news'), value: _marketing, onChanged: (v) => setState(() => _marketing = v)),
        if (passwordStore) ...[
          const SizedBox(height: 8),
          Text('Change password', style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          TextField(controller: _current, obscureText: true, decoration: const InputDecoration(labelText: 'Current password')),
          gap,
          TextField(controller: _next, obscureText: true, decoration: const InputDecoration(labelText: 'New password')),
        ],
        const SizedBox(height: 20),
        FilledButton(onPressed: _busy ? null : _save, child: _busy ? const _Spinner() : const Text('Save')),
      ],
    );
  }
}

class WalletScreen extends StatelessWidget {
  const WalletScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Wallet')),
      body: Loader<Map<String, dynamic>>(
        load: () async => asMap(await state.api.get('wallet', {'limit': 50})),
        builder: (context, data, reload) {
          final items = asMapList(data['items']);
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Card(
                  color: theme.colorScheme.primary,
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('Balance', style: TextStyle(color: theme.colorScheme.onPrimary.withValues(alpha: 0.8))),
                      const SizedBox(height: 4),
                      Text(state.money(asDouble(data['balance'])), style: TextStyle(color: theme.colorScheme.onPrimary, fontSize: 30, fontWeight: FontWeight.w700)),
                    ]),
                  ),
                ),
                const SizedBox(height: 16),
                if (items.isEmpty)
                  const MessageView(icon: Icons.account_balance_wallet_outlined, title: 'No wallet activity yet')
                else
                  Card(
                    child: Column(children: [
                      for (var i = 0; i < items.length; i++) ...[
                        if (i > 0) const Divider(height: 1),
                        Builder(builder: (context) {
                          final item = items[i];
                          final amount = asDouble(item['amount']);
                          final credit = asStr(item['type']) == 'credit' || (asStr(item['type']) != 'debit' && amount > 0);
                          return ListTile(
                            leading: Icon(credit ? Icons.south_west : Icons.north_east, color: credit ? Colors.green.shade600 : theme.colorScheme.error),
                            title: Text(asStr(item['note'], credit ? 'Credit' : 'Debit')),
                            subtitle: Text(formatDate(item['date'])),
                            trailing: Text('${credit ? '+' : '-'}${state.money(amount.abs())}',
                                style: TextStyle(fontWeight: FontWeight.w700, color: credit ? Colors.green.shade600 : theme.colorScheme.error)),
                          );
                        }),
                      ],
                    ]),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}
