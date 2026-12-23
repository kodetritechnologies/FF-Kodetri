import 'package:flutter/material.dart';

import '../api/json.dart';
import '../api/models.dart';
import '../app_state.dart';
import '../navigation.dart';
import '../sections/basic_sections.dart';
import '../widgets/common.dart';
import 'screen_sections.dart';

void openBlog(BlogCard blog) {
  if (blog.slug.isNotEmpty) {
    pushScreen('blogs', BlogDetailScreen(slug: blog.slug, title: blog.title));
  } else if (blog.url.isNotEmpty) {
    openUrl(blog.url, title: blog.title);
  }
}

class BlogTile extends StatelessWidget {
  final BlogCard blog;
  const BlogTile({super.key, required this.blog});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: InkWell(
        onTap: () => openBlog(blog),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(aspectRatio: 16 / 9, child: NetImage(blog.image, icon: Icons.article_outlined)),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(blog.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                if (blog.excerpt.isNotEmpty) Text(blog.excerpt, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
                if (formatDate(blog.date).isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(formatDate(blog.date), style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                  ),
              ]),
            ),
          ],
        ),
      ),
    );
  }
}

class BlogRow extends StatelessWidget {
  final BlogCard blog;
  const BlogRow({super.key, required this.blog});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: InkWell(
        onTap: () => openBlog(blog),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(children: [
            NetImage(blog.image, width: 96, height: 72, radius: BorderRadius.circular(10), icon: Icons.article_outlined),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(blog.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600)),
                if (blog.excerpt.isNotEmpty) Text(blog.excerpt, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
                if (formatDate(blog.date).isNotEmpty) Text(formatDate(blog.date), style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Blog posts, newest first, with endless scrolling.
class BlogsScreen extends StatefulWidget {
  const BlogsScreen({super.key});

  @override
  State<BlogsScreen> createState() => _BlogsScreenState();
}

class _BlogsScreenState extends State<BlogsScreen> {
  final List<BlogCard> _items = [];
  final _scroll = ScrollController();
  int _page = 0;
  int _pages = 1;
  bool _loading = false;
  Object? _error;
  int _refresh = 0;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.extentAfter < 400) _next();
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => _next());
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() {
      _items.clear();
      _page = 0;
      _pages = 1;
      _error = null;
      _refresh++;
    });
    await _next();
  }

  Future<void> _next() async {
    if (_loading || _page >= _pages) return;
    setState(() => _loading = true);
    try {
      final page = Paged.fromJson(await AppScope.read(context).api.get('blogs', {'page': _page + 1, 'limit': 10}), BlogCard.fromJson);
      if (!mounted) return;
      setState(() {
        _items.addAll(page.items);
        _page = page.page;
        _pages = page.items.isEmpty ? page.page : page.pages;
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Blog')),
        body: RefreshIndicator(
          onRefresh: _reload,
          child: ListView(
            controller: _scroll,
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.only(bottom: 24),
            children: [
              ScreenSections(slug: 'blogs', refresh: _refresh),
              if (_items.isEmpty && _error != null)
                ErrorView(error: _error!, onRetry: _reload)
              else if (_items.isEmpty && !_loading && _page > 0)
                const MessageView(icon: Icons.article_outlined, title: 'No posts yet')
              else
                for (final blog in _items) Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: BlogRow(blog: blog)),
              if (_loading) const LoadingView(padding: 24),
            ],
          ),
        ),
      );
}

class BlogDetailScreen extends StatelessWidget {
  final String slug;
  final String? title;
  const BlogDetailScreen({super.key, required this.slug, this.title});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(title ?? 'Blog', maxLines: 1, overflow: TextOverflow.ellipsis)),
      body: Loader<Map<String, dynamic>>(
        load: () async => asMap(await state.api.get('blogs/${Uri.encodeComponent(slug)}')),
        builder: (context, post, reload) {
          final image = asStrOrNull(post['image']);
          final url = asStr(post['url']);
          return ListView(
            padding: const EdgeInsets.only(bottom: 32),
            children: [
              if (image != null) AspectRatio(aspectRatio: 16 / 9, child: NetImage(image)),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(asStr(post['name'], title ?? ''), style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
                  if (formatDate(post['published_at']).isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text(formatDate(post['published_at']), style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                    ),
                ]),
              ),
              HtmlBlock(asStr(post['content'])),
              if (url.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: OutlinedButton.icon(onPressed: () => openUrl(url, title: asStr(post['name'])), icon: const Icon(Icons.open_in_new), label: const Text('Open on the website')),
                ),
            ],
          );
        },
      ),
    );
  }
}
