import 'dart:io';

import 'package:elektruy/core/project/project_doc.dart';
import 'package:elektruy/core/project/project_repository.dart';
import 'package:elektruy/core/services/auth_service.dart';
import 'package:elektruy/core/services/update_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  group('UpdateService', () {
    test('reads VERSION from apk-info.js', () {
      const js = "window.ELEKTRUY_APK = {\n    VERSION: '1.0.14',\n    FILE: 'x'\n};";
      expect(UpdateService.parseVersion(js), '1.0.14');
      expect(UpdateService.parseVersion('nothing here'), isNull);
    });

    test('compares dotted versions numerically', () {
      expect(UpdateService.isNewer('1.0.15', '1.0.9'), isTrue);
      expect(UpdateService.isNewer('1.0.14', '1.0.14'), isFalse);
      expect(UpdateService.isNewer('1.0.13', '1.0.14'), isFalse);
      expect(UpdateService.isNewer('1.1.0', '1.0.99+99'), isTrue);
    });
  });

  group('sync', () {
    test('server copy is newer only when it changed after the one we saw', () {
      expect(ProjectRepository.isRemoteNewer('2026-12-01T10:00:00Z', '2026-12-02T10:00:00Z'), isTrue);
      expect(ProjectRepository.isRemoteNewer('2026-12-02T10:00:00Z', '2026-12-02T10:00:00Z'), isFalse);
      expect(ProjectRepository.isRemoteNewer(null, '2026-12-02T10:00:00Z'), isFalse);
    });

    test('remote_at survives a JSON round trip; synced flag is not stored', () {
      final doc = ProjectDoc(id: 'p1', title: 'Zal', remoteAt: '2026-12-02T10:00:00Z')..synced = true;
      final back = ProjectDoc.fromJson(doc.toJson());
      expect(back.remoteAt, '2026-12-02T10:00:00Z');
      expect(back.synced, isFalse);
      expect(doc.toJson().containsKey('synced'), isFalse);
    });
  });

  group('sign-in errors', () {
    test('are classified for plain-language messages', () {
      expect(classifySignInError(AuthCancelled()), SignInProblem.cancelled);
      expect(classifySignInError(const SocketException('Failed host lookup')), SignInProblem.network);
      expect(
        classifySignInError(const GoogleSignInException(code: GoogleSignInExceptionCode.clientConfigurationError)),
        SignInProblem.googleSetup,
      );
      expect(
        classifySignInError(const GoogleSignInException(code: GoogleSignInExceptionCode.unknownError, description: '[16] Account reauth failed. DEVELOPER_ERROR')),
        SignInProblem.googleSetup,
      );
      expect(classifySignInError(const AuthException('Invalid token')), SignInProblem.server);
      expect(classifySignInError(StateError('x')), SignInProblem.unknown);
    });
  });
}
