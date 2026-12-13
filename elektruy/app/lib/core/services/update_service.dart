import 'dart:async';
import 'dart:convert';
import 'dart:io';

/// The APK is distributed from energyvibe.uz (not a store), so the app checks the
/// download page's `apk-info.js` (written by the release workflow) for a newer version.
class UpdateService {
  static final infoUrl = Uri.parse('https://energyvibe.uz/elektr-uy/apk-info.js');
  static final downloadPage = Uri.parse('https://energyvibe.uz/elektr-uy/#install');

  /// Latest published version, or null when it cannot be read (offline, changed format).
  static Future<String?> latestVersion() async {
    final http = HttpClient()..connectionTimeout = const Duration(seconds: 8);
    try {
      final req = await http.getUrl(infoUrl);
      final res = await req.close().timeout(const Duration(seconds: 10));
      if (res.statusCode != 200) return null;
      final body = await res.transform(utf8.decoder).join().timeout(const Duration(seconds: 10));
      return parseVersion(body);
    } catch (_) {
      return null;
    } finally {
      http.close(force: true);
    }
  }

  /// Reads `VERSION: '1.0.14'` from apk-info.js.
  static String? parseVersion(String js) {
    final m = RegExp(r'''VERSION\s*:\s*['"]([0-9]+(?:\.[0-9]+)*)['"]''').firstMatch(js);
    return m?.group(1);
  }

  /// True when [latest] is a higher dotted version than [current] ("1.0.15" > "1.0.9").
  static bool isNewer(String latest, String current) {
    List<int> parts(String v) => v.split(RegExp(r'[.+]')).map((p) => int.tryParse(p) ?? 0).toList();
    final a = parts(latest), b = parts(current.split('+').first);
    for (var i = 0; i < 3; i++) {
      final x = i < a.length ? a[i] : 0, y = i < b.length ? b[i] : 0;
      if (x != y) return x > y;
    }
    return false;
  }
}
