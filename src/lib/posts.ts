import { getCollection, type CollectionEntry } from 'astro:content';
import { POSTS_PER_PAGE } from '@/lib/pagination';

export type Post = CollectionEntry<'posts'>;

/** 全部文章，按发布日期倒序 */
export async function getAllPosts(): Promise<Post[]> {
  const posts = await getCollection('posts');
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** 分页总数（至少 1，避免空站点时出现 0 页） */
export function getPageCount(postCount: number) {
  return Math.max(1, Math.ceil(postCount / POSTS_PER_PAGE));
}

/** 取第 page 页（从 1 开始）的文章，以及分页所需的元信息 */
export async function getPostsPage(page: number) {
  const posts = await getAllPosts();
  const start = (page - 1) * POSTS_PER_PAGE;

  return {
    posts: posts.slice(start, start + POSTS_PER_PAGE),
    totalPosts: posts.length,
    totalPages: getPageCount(posts.length),
  };
}
