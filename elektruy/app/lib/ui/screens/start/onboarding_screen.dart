import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../widgets/common.dart';
import 'consent_screen.dart';

/// One short intro screen, then the mandatory safety & disclaimer acceptance.
/// Signing in is not part of the first run: it is offered later, when it helps.
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  bool _intro = true;

  @override
  Widget build(BuildContext context) {
    if (!_intro) return const ConsentBody(firstTime: true);
    final l = context.l;
    final t = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Column(children: [
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Column(children: [
                const SizedBox(height: 24),
                const Illustration('cable_route', height: 200),
                const SizedBox(height: 28),
                Text(l.onbTitle, textAlign: TextAlign.center, style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
                const SizedBox(height: 12),
                Text(l.onbBody, textAlign: TextAlign.center, style: t.textTheme.bodyLarge),
                const SizedBox(height: 20),
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Icon(Icons.health_and_safety, color: t.colorScheme.primary),
                  const SizedBox(width: 12),
                  Expanded(child: Text(l.onb3Body, style: t.textTheme.bodyMedium)),
                ]),
              ]),
            ),
          ),
          BottomAction(
            child: FilledButton(onPressed: () => setState(() => _intro = false), child: Text(l.onbStart)),
          ),
        ]),
      ),
    );
  }
}
