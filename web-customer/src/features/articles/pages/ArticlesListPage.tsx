import { ArrowRight, ChevronRight, Clock, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  ARTICLE_CATEGORIES,
  ARTICLES,
} from "@/features/articles/data/articlesData";

// ---------------------------------------------------------------------------
// ArticlesListPage
// Output: danh sach bai viet (/articles) co loc danh muc va tim kiem
// ---------------------------------------------------------------------------

export function ArticlesListPage() {
  const [activeCategory, setActiveCategory] = useState("Tất cả");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    document.title = "Bài viết & Tin tức | VietCargo";
    window.scrollTo(0, 0);
  }, []);

  const filteredArticles = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return ARTICLES.filter((article) => {
      const matchCategory =
        activeCategory === "Tất cả" || article.category === activeCategory;
      const matchKeyword =
        !keyword ||
        article.title.toLowerCase().includes(keyword) ||
        article.summary.toLowerCase().includes(keyword) ||
        article.category.toLowerCase().includes(keyword);
      return matchCategory && matchKeyword;
    });
  }, [activeCategory, searchQuery]);

  const showFeaturedBanner =
    activeCategory === "Tất cả" && searchQuery.trim() === "" && filteredArticles.length > 0;
  const featuredArticle = showFeaturedBanner ? filteredArticles[0] : null;
  const gridArticles = showFeaturedBanner
    ? filteredArticles.slice(1)
    : filteredArticles;

  return (
    <div className="space-y-10 pb-12">
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
      >
        <Link to="/" className="hover:text-foreground">
          Trang chủ
        </Link>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
        <span className="font-medium text-primary">Bài viết</span>
      </nav>

      <header className="space-y-3">
        <span className="block h-1.5 w-14 rounded-full bg-primary" aria-hidden="true" />
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Bài viết &amp; Tin tức
        </h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          Cập nhật thông tin hạ tầng, chính sách cước, kinh nghiệm vận tải và thông quan xuất nhập khẩu mới nhất từ VietCargo.
        </p>
      </header>

      <div className="flex flex-col gap-4 border-y py-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {ARTICLE_CATEGORIES.map((category) => {
            const isActive = activeCategory === category;
            return (
              <Button
                key={category}
                type="button"
                variant={isActive ? "default" : "outline"}
                size="sm"
                onClick={() => setActiveCategory(category)}
                className="rounded-full"
              >
                {category}
              </Button>
            );
          })}
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Tìm bài viết…"
            aria-label="Tìm bài viết"
            className="pl-9"
          />
        </div>
      </div>

      {filteredArticles.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed bg-muted/40 px-6 py-16 text-center">
          <p className="text-base font-medium text-foreground">
            Không tìm thấy bài viết phù hợp với bộ lọc hiện tại.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setActiveCategory("Tất cả");
              setSearchQuery("");
            }}
          >
            Xóa bộ lọc
          </Button>
        </div>
      ) : (
        <div className="space-y-10">
          {featuredArticle && (
            <Card className="group overflow-hidden">
              <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <Link
                  to={`/articles/${featuredArticle.slug}`}
                  className="block overflow-hidden bg-muted"
                >
                  <img
                    src={featuredArticle.imageSrc}
                    alt={featuredArticle.imageAlt}
                    className="aspect-video h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
                    loading="eager"
                  />
                </Link>
                <CardContent className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:p-10">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Badge>{featuredArticle.category}</Badge>
                      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        <span>{featuredArticle.date}</span>
                      </span>
                      <span className="text-sm text-muted-foreground">
                        · {featuredArticle.readTime}
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold leading-snug tracking-tight sm:text-3xl">
                      <Link
                        to={`/articles/${featuredArticle.slug}`}
                        className="transition-colors hover:text-primary"
                      >
                        {featuredArticle.title}
                      </Link>
                    </h2>
                    <p className="text-base leading-relaxed text-muted-foreground">
                      {featuredArticle.summary}
                    </p>
                  </div>

                  <div>
                    <Button asChild size="lg" className="rounded-full px-7">
                      <Link to={`/articles/${featuredArticle.slug}`}>
                        <span>Đọc bài viết</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </div>
            </Card>
          )}

          {gridArticles.length > 0 && (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {gridArticles.map((article) => (
                <Card
                  key={article.id}
                  className="group flex flex-col justify-between overflow-hidden"
                >
                  <div>
                    <Link
                      to={`/articles/${article.slug}`}
                      className="block overflow-hidden bg-muted"
                    >
                      <img
                        src={article.imageSrc}
                        alt={article.imageAlt}
                        className="aspect-[16/10] w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                    </Link>
                    <div className="space-y-3 p-5 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{article.category}</Badge>
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{article.date}</span>
                        </span>
                      </div>
                      <h2 className="line-clamp-2 text-lg font-bold leading-snug">
                        <Link
                          to={`/articles/${article.slug}`}
                          className="transition-colors hover:text-primary"
                        >
                          {article.title}
                        </Link>
                      </h2>
                      <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                        {article.summary}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-5 pb-5 pt-2">
                    <span className="text-xs text-muted-foreground">
                      {article.readTime}
                    </span>
                    <Link
                      to={`/articles/${article.slug}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                    >
                      <span>Chi tiết</span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}