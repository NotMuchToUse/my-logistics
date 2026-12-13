import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronRight,
  Clock,
  Link2,
  User,
} from "lucide-react";
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  getArticleBySlug,
  getRelatedArticles,
} from "@/features/articles/data/articlesData";

// ---------------------------------------------------------------------------
// ArticleDetailPage
// Output: trang chi tiet bai viet (/articles/:slug) va danh sach lien quan
// ---------------------------------------------------------------------------

export function ArticleDetailPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const article = getArticleBySlug(slug);
  const relatedArticles = getRelatedArticles(slug, 3);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (article) {
      document.title = `${article.title} | VietCargo`;
    } else {
      document.title = "Không tìm thấy bài viết | VietCargo";
    }
  }, [article, slug]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Đã sao chép liên kết bài viết.");
    } catch {
      toast.error("Không thể sao chép liên kết. Vui lòng thử lại.");
    }
  }

  if (!article) {
    return (
      <section className="mx-auto flex max-w-xl flex-col items-center gap-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Không tìm thấy bài viết</h1>
        <p className="text-sm text-muted-foreground">
          Bài viết bạn truy cập có thể đã được gỡ hoặc đường dẫn không chính xác.
        </p>
        <Button asChild>
          <Link to="/articles">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại danh sách bài viết</span>
          </Link>
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-14 pb-12">
      <article className="mx-auto max-w-4xl space-y-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
        >
          <Link to="/" className="hover:text-foreground">
            Trang chủ
          </Link>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <Link to="/articles" className="hover:text-foreground">
            Bài viết
          </Link>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span className="line-clamp-1 font-medium text-primary">
            {article.title}
          </span>
        </nav>

        <header className="space-y-5">
          <Badge variant="secondary">{article.category}</Badge>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            {article.title}
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-4 border-y py-3.5 text-sm text-muted-foreground">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="inline-flex items-center gap-1.5">
                <User className="h-4 w-4" aria-hidden="true" />
                <span>{article.author}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                <span>{article.date}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>{article.readTime}</span>
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyLink}
              className="gap-1.5"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>Sao chép link</span>
            </Button>
          </div>
        </header>

        <figure className="overflow-hidden rounded-2xl border bg-muted shadow-sm">
          <img
            src={article.imageSrc}
            alt={article.imageAlt}
            className="aspect-[16/9] w-full object-cover object-center"
            loading="eager"
          />
        </figure>

        <p className="rounded-r-xl border-l-4 border-primary bg-muted/40 px-5 py-4 text-base font-medium leading-relaxed text-foreground/90 sm:text-lg">
          {article.summary}
        </p>

        <div className="space-y-8 text-base leading-8 text-foreground/85 sm:text-[17px]">
          {article.sections.map((section, idx) => (
            <section key={idx} className="space-y-4">
              {section.heading && (
                <h2 className="text-2xl font-bold tracking-tight text-foreground">
                  {section.heading}
                </h2>
              )}
              {section.paragraphs.map((paragraph, pIdx) => (
                <p key={pIdx}>{paragraph}</p>
              ))}
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-6">
          <div className="flex flex-wrap items-center gap-2">
            {article.tags.map((tag) => (
              <Badge key={tag} variant="outline">
                #{tag}
              </Badge>
            ))}
          </div>

          <Button asChild variant="outline">
            <Link to="/articles">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Tất cả bài viết</span>
            </Link>
          </Button>
        </div>
      </article>

      {relatedArticles.length > 0 && (
        <section className="mx-auto max-w-6xl space-y-8 border-t pt-12">
          <div className="flex flex-col items-center space-y-3 text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Bài viết liên quan
            </h2>
            <span className="h-1 w-14 rounded-full bg-primary" aria-hidden="true" />
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {relatedArticles.map((item) => (
              <Card
                key={item.id}
                className="group flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <Link
                    to={`/articles/${item.slug}`}
                    className="block overflow-hidden bg-muted"
                  >
                    <img
                      src={item.imageSrc}
                      alt={item.imageAlt}
                      className="aspect-[16/10] w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  </Link>
                  <div className="space-y-2.5 p-5 pb-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{item.category}</Badge>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{item.date}</span>
                      </span>
                    </div>
                    <h3 className="line-clamp-2 text-base font-bold leading-snug sm:text-lg">
                      <Link
                        to={`/articles/${item.slug}`}
                        className="transition-colors hover:text-primary"
                      >
                        {item.title}
                      </Link>
                    </h3>
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {item.summary}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end px-5 pb-4 pt-1">
                  <Link
                    to={`/articles/${item.slug}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                  >
                    <span>Chi tiết</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}