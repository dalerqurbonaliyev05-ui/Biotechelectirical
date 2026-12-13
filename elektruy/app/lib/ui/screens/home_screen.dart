import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/project/project_doc.dart';
import '../../core/services/update_service.dart';
import '../../state/providers.dart';
import '../theme.dart';
import '../widgets/common.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  static bool _updateChecked = false;

  @override
  void initState() {
    super.initState();
    if (!_updateChecked && Platform.isAndroid) {
      _updateChecked = true;
      unawaited(_checkUpdate());
    }
  }

  /// Once per app start: offer a newer APK unless the user said "Later" to that version.
  Future<void> _checkUpdate() async {
    final latest = await UpdateService.latestVersion();
    if (latest == null || !mounted) return;
    final current = (await PackageInfo.fromPlatform()).version;
    final prefs = ref.read(prefsProvider);
    if (!UpdateService.isNewer(latest, current) || prefs.getString('update_dismissed') == latest || !mounted) return;
    final l = context.l;
    final go = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.system_update),
        title: Text(l.updateTitle),
        content: Text(l.updateBody(latest)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.updateLater)),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(l.updateNow)),
        ],
      ),
    );
    if (go == true) {
      await launchUrl(UpdateService.downloadPage, mode: LaunchMode.externalApplication);
    } else {
      await prefs.setString('update_dismissed', latest);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final user = ref.watch(currentUserProvider);
    final projects = ref.watch(projectsProvider);
    final name = (user?.userMetadata?['full_name'] ?? user?.userMetadata?['name']) as String?;
    final first = name?.split(' ').first;

    final actions = [
      (Icons.school_rounded, l.lessons, '/lessons', const Color(0xFF1E66F5)),
      (Icons.calculate, l.materialsCalc, '/materials', const Color(0xFF6A1B9A)),
      (Icons.fact_check, l.checkWork, '/check', const Color(0xFF2E7D32)),
      (Icons.engineering, l.electricians, '/electricians', const Color(0xFFEF6C00)),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text(first == null ? l.homeGreetingAnon : l.homeGreeting(first)),
        actions: [IconButton(onPressed: () => context.push('/settings'), icon: const Icon(Icons.settings_outlined), tooltip: l.settings)],
      ),
      body: Column(children: [
        const OfflineBanner(),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () => ref.read(syncProvider).run(),
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
              if (user == null) ...[
                Card(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
                    child: Row(children: [
                      Icon(Icons.cloud_upload_outlined, color: Theme.of(context).colorScheme.primary),
                      const SizedBox(width: 12),
                      Expanded(child: Text(l.homeSignInBanner)),
                      TextButton(onPressed: () => context.push('/signin'), child: Text(l.homeSignInAction)),
                    ]),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              _HeroCard(title: l.newProject, hint: l.homeNewProjectHint, onTap: () => context.push('/project/new')),
              const SizedBox(height: 16),
              GridView(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: 12, crossAxisSpacing: 12, mainAxisExtent: 108),
                children: [
                  for (final (icon, label, path, color) in actions)
                    Card(
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () => context.push(path),
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                            Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(14)),
                              child: Icon(icon, color: color),
                            ),
                            Text(label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15, height: 1.2), maxLines: 2, overflow: TextOverflow.ellipsis),
                          ]),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              SectionTitle(l.myProjects),
              projects.when(
                loading: () => const Skeleton(lines: 2),
                error: (e, _) => ErrorView(message: l.errorGeneric, onRetry: () => ref.invalidate(projectsProvider)),
                data: (list) => list.isEmpty
                    ? EmptyState(icon: Icons.home_work_outlined, title: l.noProjects, body: l.noProjectsHint)
                    : Column(children: [for (final p in list) _ProjectCard(doc: p)]),
              ),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _ProjectCard extends ConsumerWidget {
  const _ProjectCard({required this.doc});

  final ProjectDoc doc;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l;
    final lang = ref.watch(langProvider);
    final (risk, status) = doc.outOfScope
        ? (Risk.danger, l.statusOutOfScope)
        : switch (doc.status) {
            ProjectStatus.draft => (Risk.warn, l.statusDraft),
            ProjectStatus.planned => (Risk.ok, l.statusPlanned),
            ProjectStatus.inProgress => (Risk.warn, l.statusInProgress),
            ProjectStatus.done => (Risk.ok, l.statusDone),
          };
    final photo = doc.photos.isEmpty ? null : doc.photos.first.localPath;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () {
            if (doc.outOfScope) {
              context.push('/project/${doc.id}/oos');
            } else if (doc.result != null) {
              context.push('/project/${doc.id}');
            } else {
              context.push('/project/${doc.id}/edit');
            }
          },
          onLongPress: () => _delete(context, ref),
          child: Row(children: [
            Container(
              width: 84,
              height: 84,
              margin: const EdgeInsets.all(8),
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(16)),
              child: photo != null && File(photo).existsSync()
                  ? Image.file(File(photo), fit: BoxFit.cover, cacheWidth: 300)
                  : Container(
                      color: Theme.of(context).colorScheme.surfaceContainerHighest,
                      child: const Icon(Icons.meeting_room_outlined, size: 40),
                    ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(doc.title.isEmpty ? l.projectUntitled : doc.title,
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16), maxLines: 1, overflow: TextOverflow.ellipsis),
                  const SizedBox(height: 4),
                  Text(
                    [
                      if (doc.hasDimensions) '${doc.length!.toStringAsFixed(1)}×${doc.width!.toStringAsFixed(1)}×${doc.height!.toStringAsFixed(1)} ${l.unitM}',
                      DateFormat.yMMMd(lang).format(doc.updatedAt),
                    ].join(' · '),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 8),
                  Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                    RiskChip(risk: risk, label: status),
                    _SyncBadge(synced: doc.synced),
                  ]),
                ]),
              ),
            ),
            PopupMenuButton<String>(
              tooltip: l.projectMenu,
              icon: const Icon(Icons.more_vert),
              onSelected: (v) => v == 'rename' ? _rename(context, ref) : _delete(context, ref),
              itemBuilder: (_) => [
                PopupMenuItem(value: 'rename', child: ListTile(leading: const Icon(Icons.edit_outlined), title: Text(l.projectRename))),
                PopupMenuItem(
                  value: 'delete',
                  child: ListTile(leading: const Icon(Icons.delete_outline, color: RiskColors.danger), title: Text(l.delete)),
                ),
              ],
            ),
          ]),
        ),
      ),
    );
  }
}


extension on _ProjectCard {
  Future<void> _delete(BuildContext context, WidgetRef ref) async {
    final l = context.l;
    if (await confirmDialog(context, title: l.deleteProjectConfirm, ok: l.delete, danger: true)) {
      await ref.read(projectsProvider.notifier).delete(doc);
    }
  }

  Future<void> _rename(BuildContext context, WidgetRef ref) async {
    final l = context.l;
    final ctrl = TextEditingController(text: doc.title);
    final name = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.projectRename),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          maxLength: 80,
          textCapitalization: TextCapitalization.sentences,
          decoration: InputDecoration(labelText: l.projectNameLabel),
          onSubmitted: (v) => Navigator.pop(ctx, v),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(ctx, ctrl.text), child: Text(l.save)),
        ],
      ),
    );
    ctrl.dispose();
    final title = name?.trim();
    if (title == null || title == doc.title) return;
    await ref.read(projectsProvider.notifier).save(doc..title = title);
    unawaited(ref.read(syncProvider).run());
  }
}

/// "Saved to account" vs "Only on this phone" for a project card.
class _SyncBadge extends StatelessWidget {
  const _SyncBadge({required this.synced});

  final bool synced;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final color = synced ? RiskColors.ok : Theme.of(context).colorScheme.onSurfaceVariant;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Icon(synced ? Icons.cloud_done_outlined : Icons.phone_android, size: 16, color: color),
      const SizedBox(width: 4),
      Text(synced ? l.projectSynced : l.projectLocalOnly, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: color)),
    ]);
  }
}

class _HeroCard extends StatelessWidget {
  const _HeroCard({required this.title, required this.hint, required this.onTap});

  final String title;
  final String hint;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Material(
      borderRadius: BorderRadius.circular(24),
      clipBehavior: Clip.antiAlias,
      child: Ink(
        decoration: const BoxDecoration(
          gradient: LinearGradient(colors: [Color(0xFF1E66F5), Color(0xFF3D8BFF)], begin: Alignment.topLeft, end: Alignment.bottomRight),
        ),
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 6),
                  Text(hint, style: const TextStyle(color: Color(0xFFE3ECFF), fontSize: 14, height: 1.35)),
                ]),
              ),
              const SizedBox(width: 12),
              Container(
                width: 60,
                height: 60,
                decoration: BoxDecoration(color: scheme.secondary, borderRadius: BorderRadius.circular(18)),
                child: Icon(Icons.add_a_photo_rounded, size: 30, color: scheme.onSecondary),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
