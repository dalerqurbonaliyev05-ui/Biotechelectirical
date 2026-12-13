import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/services/auth_service.dart';
import '../../../l10n/gen/app_localizations.dart';
import '../../../state/providers.dart';
import '../../widgets/common.dart';

/// Plain-language text for a sign-in failure (never the raw exception).
String signInErrorText(AppLocalizations l, Object e) {
  if (e is TelegramAuthError) return e.message;
  return switch (classifySignInError(e)) {
    SignInProblem.notConfigured || SignInProblem.googleSetup => l.signInErrGoogleSetup,
    SignInProblem.network => l.signInErrNetwork,
    SignInProblem.server => l.signInErrServer,
    _ => l.signInErrUnknown,
  };
}

/// Optional sign-in (Google or a Telegram code). Opened from the home banner,
/// settings or a feature that needs an account; "Not now" goes back.
class SignInScreen extends ConsumerStatefulWidget {
  const SignInScreen({super.key});

  @override
  ConsumerState<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends ConsumerState<SignInScreen> {
  bool _busy = false;

  void _leave() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go('/home');
    }
  }

  Future<void> _google() async {
    final auth = ref.read(authServiceProvider);
    final l = context.l;
    if (auth == null) {
      showSnack(context, l.signInErrNetwork, error: true);
      return;
    }
    setState(() => _busy = true);
    try {
      await auth.signInWithGoogle();
      await ref.read(settingsProvider.notifier).setOfflineMode(false);
    } on AuthCancelled {
      // user closed the account picker
    } catch (e) {
      debugPrint('Google sign-in failed: $e');
      if (mounted) showSnack(context, signInErrorText(l, e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _telegram() async {
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const TelegramSignInSheet(),
    );
    if (ok == true) await ref.read(settingsProvider.notifier).setOfflineMode(false);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        actions: [TextButton(onPressed: _busy ? null : _leave, child: Text(l.signInLater))],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
          child: Column(children: [
            const Spacer(),
            const Illustration('electrician', height: 180),
            const SizedBox(height: 24),
            Text(l.signInTitle, style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
            const SizedBox(height: 12),
            Text(l.signInBody, textAlign: TextAlign.center, style: t.textTheme.bodyLarge),
            const Spacer(),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: _busy ? null : _telegram,
                icon: const Icon(Icons.send_rounded),
                label: Text(l.signInTelegram),
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: _busy ? null : _google,
                icon: _busy
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5))
                    : const Icon(Icons.login),
                label: Text(l.signInGoogle),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Two steps: open the bot (it replies with a code), then type the code here.
/// Pops `true` once signed in.
class TelegramSignInSheet extends ConsumerStatefulWidget {
  const TelegramSignInSheet({super.key});

  @override
  ConsumerState<TelegramSignInSheet> createState() => _TelegramSignInSheetState();
}

class _TelegramSignInSheetState extends ConsumerState<TelegramSignInSheet> {
  final _code = TextEditingController();
  TelegramLoginRequest? _request;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _openBot() async {
    final auth = ref.read(authServiceProvider);
    final l = context.l;
    if (auth == null) {
      setState(() => _error = l.signInErrNetwork);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final req = _request ?? await auth.startTelegram(lang: ref.read(langProvider));
      _request = req;
      final opened = await launchUrl(req.botUrl, mode: LaunchMode.externalApplication);
      if (!opened && mounted) setState(() => _error = l.tgCannotOpen);
    } catch (e) {
      debugPrint('Telegram start failed: $e');
      if (mounted) setState(() => _error = signInErrorText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verify() async {
    final auth = ref.read(authServiceProvider);
    final req = _request;
    final l = context.l;
    if (auth == null || req == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await auth.verifyTelegram(requestId: req.requestId, code: _code.text.trim(), lang: ref.read(langProvider));
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      debugPrint('Telegram verify failed: $e');
      if (mounted) setState(() => _error = signInErrorText(l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    final codeReady = _code.text.trim().length == 6;
    return Padding(
      padding: EdgeInsets.fromLTRB(24, 8, 24, 24 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(l.tgSheetTitle, style: t.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
        const SizedBox(height: 16),
        Text(l.tgStepOpen, style: t.textTheme.bodyLarge),
        const SizedBox(height: 8),
        FilledButton.tonalIcon(
          onPressed: _busy ? null : _openBot,
          icon: const Icon(Icons.send_rounded),
          label: Text(l.tgOpenBot),
        ),
        const SizedBox(height: 20),
        Text(l.tgStepCode, style: t.textTheme.bodyLarge),
        const SizedBox(height: 8),
        TextField(
          controller: _code,
          enabled: _request != null && !_busy,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
          autofillHints: const [AutofillHints.oneTimeCode],
          textAlign: TextAlign.center,
          style: t.textTheme.headlineSmall?.copyWith(letterSpacing: 8, fontWeight: FontWeight.w700),
          decoration: InputDecoration(labelText: l.tgCodeLabel, border: const OutlineInputBorder()),
          onChanged: (_) => setState(() {}),
          onSubmitted: (_) => codeReady ? _verify() : null,
        ),
        if (_error != null) ...[
          const SizedBox(height: 12),
          Text(_error!, style: TextStyle(color: t.colorScheme.error)),
        ],
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _busy || _request == null || !codeReady ? null : _verify,
          child: _busy
              ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5))
              : Text(l.tgConfirm),
        ),
      ]),
    );
  }
}
