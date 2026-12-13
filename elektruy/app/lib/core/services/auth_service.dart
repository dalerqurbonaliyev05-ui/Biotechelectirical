import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../env.dart';

class AuthNotConfigured implements Exception {
  @override
  String toString() => 'GOOGLE_WEB_CLIENT_ID is not set for this build';
}

class AuthCancelled implements Exception {}

/// Server-side error from tg-auth, already localized (`message`).
class TelegramAuthError implements Exception {
  TelegramAuthError(this.code, this.message);

  final String code;
  final String message;

  @override
  String toString() => message;
}

/// A pending "sign in with Telegram" request: open [botUrl], then enter the code.
class TelegramLoginRequest {
  TelegramLoginRequest({required this.requestId, required this.botUrl, required this.botUsername});

  final String requestId;
  final Uri botUrl;
  final String botUsername;
}

/// What went wrong while signing in, for a plain-language message.
enum SignInProblem { cancelled, notConfigured, googleSetup, network, server, unknown }

SignInProblem classifySignInError(Object e) {
  if (e is AuthCancelled) return SignInProblem.cancelled;
  if (e is AuthNotConfigured) return SignInProblem.notConfigured;
  if (e is SocketException || e is TimeoutException || e is HandshakeException) return SignInProblem.network;
  if (e is AuthRetryableFetchException) return SignInProblem.network;
  if (e is GoogleSignInException) {
    // clientConfigurationError / providerConfigurationError: the app's SHA-1 or client ID
    // is not registered in Google Cloud (a setup problem, not the user's fault).
    final c = e.code.name.toLowerCase();
    if (c.contains('configuration')) return SignInProblem.googleSetup;
    if (c.contains('interrupted') || c.contains('uiunavailable')) return SignInProblem.network;
    final d = '${e.description}'.toLowerCase();
    if (d.contains('developer_error') || d.contains(' 10:') || d.contains('[10]')) return SignInProblem.googleSetup;
    if (d.contains('network') || d.contains(' 7:')) return SignInProblem.network;
    return SignInProblem.unknown;
  }
  if (e is AuthException) {
    final m = e.message.toLowerCase();
    if (m.contains('network') || m.contains('socket') || m.contains('failed host lookup')) return SignInProblem.network;
    return SignInProblem.server;
  }
  final m = e.toString().toLowerCase();
  if (m.contains('socketexception') || m.contains('failed host lookup') || m.contains('connection')) return SignInProblem.network;
  return SignInProblem.unknown;
}

/// Sign-in: Google (the native Google account picker returns an ID token that
/// Supabase verifies) or a one-time Telegram code. A per-session nonce is passed hashed to
/// Google and raw to Supabase so the token cannot be replayed elsewhere.
class AuthService {
  AuthService(this.client);

  final SupabaseClient client;
  bool _initialized = false;
  late final String _rawNonce = _randomNonce();

  static String _randomNonce([int length = 32]) {
    final r = Random.secure();
    return base64Url.encode(List<int>.generate(length, (_) => r.nextInt(256))).replaceAll('=', '');
  }

  Future<void> _init() async {
    if (_initialized) return;
    if (Env.googleWebClientId.isEmpty) throw AuthNotConfigured();
    await GoogleSignIn.instance.initialize(
      serverClientId: Env.googleWebClientId,
      nonce: sha256.convert(utf8.encode(_rawNonce)).toString(),
    );
    _initialized = true;
  }

  Future<AuthResponse> signInWithGoogle() async {
    await _init();
    final GoogleSignInAccount account;
    try {
      account = await GoogleSignIn.instance.authenticate(scopeHint: const ['email', 'profile']);
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled) throw AuthCancelled();
      rethrow;
    }
    final idToken = account.authentication.idToken;
    if (idToken == null) throw const AuthException('Google did not return an ID token');
    return client.auth.signInWithIdToken(provider: OAuthProvider.google, idToken: idToken, nonce: _rawNonce);
  }

  /// Step 1 of Telegram sign-in: the server creates a short-lived request and returns
  /// a t.me deep link; the bot answers there with a 6-digit code.
  Future<TelegramLoginRequest> startTelegram({required String lang}) async {
    final j = await _invoke('tg-auth', {'action': 'start', 'lang': lang});
    return TelegramLoginRequest(
      requestId: j['request_id'] as String,
      botUrl: Uri.parse(j['bot_url'] as String),
      botUsername: (j['bot_username'] as String?) ?? '',
    );
  }

  /// Step 2: the server checks the code and returns a one-time token for our own session.
  Future<AuthResponse> verifyTelegram({required String requestId, required String code, required String lang}) async {
    final j = await _invoke('tg-auth', {'action': 'verify', 'request_id': requestId, 'code': code, 'lang': lang});
    return client.auth.verifyOTP(tokenHash: j['token_hash'] as String, type: OtpType.magiclink);
  }

  Future<Map<String, dynamic>> _invoke(String fn, Map<String, dynamic> body) async {
    try {
      final res = await client.functions.invoke(fn, body: body).timeout(const Duration(seconds: 25));
      return (res.data as Map).cast<String, dynamic>();
    } on FunctionException catch (e) {
      final d = e.details;
      if (d is Map && d['message'] is String) {
        throw TelegramAuthError((d['error'] as String?) ?? 'error', d['message'] as String);
      }
      throw TelegramAuthError('server_error', e.reasonPhrase ?? 'HTTP ${e.status}');
    }
  }

  Future<void> signOut() async {
    try {
      if (_initialized) await GoogleSignIn.instance.signOut();
    } catch (_) {
      // The Google session may already be gone; the Supabase sign-out below is what matters.
    }
    await client.auth.signOut();
  }
}
