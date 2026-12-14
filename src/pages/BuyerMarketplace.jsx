import { useEffect, useState } from "react";
import {
  getMarketplaceProducts,
  getCategories,
  getFarmerReviews,
} from "../services/api";
import { Link } from "react-router-dom";
import PublicNavbar from "../components/PublicNavbar";
import { useSearchParams } from "react-router-dom";

function ProductCard({ product, rating, imageUrl, formatPrice }) {
  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[#e2e8db] bg-white shadow-[0_8px_24px_rgba(7,39,24,0.11)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_15px_30px_rgba(7,39,24,0.17)]">
      {/* Product image */}
      <Link
        to={`/buyer/products/${product._id}`}
        className="relative block aspect-square overflow-hidden bg-[#e9eee2]"
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center px-2 text-center text-xs text-[#849585]">
            Product image unavailable
          </div>
        )}

        <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-1 text-[9px] font-semibold text-[#194c35] shadow-sm sm:text-[10px]">
          Farm fresh
        </span>
      </Link>

      {/* Product information */}
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="line-clamp-2 min-h-[2.5rem] font-serif text-sm font-semibold leading-5 text-[#183b2b] sm:text-base">
          {product.name}
        </h3>

        <p className="mt-1 truncate text-[11px] text-[#6b796c] sm:text-xs">
          By{" "}
          <span className="font-semibold text-[#356449]">
            {product.farmer?.name || "Local farmer"}
          </span>
        </p>

        <div className="mt-2 text-[11px]">
          {rating?.totalReviews > 0 ? (
            <span className="font-semibold text-[#a77728]">
              ★ {rating.averageRating}/5
              <span className="ml-1 font-normal text-[#7b857b]">
                ({rating.totalReviews})
              </span>
            </span>
          ) : (
            <span className="text-[#8a948b]">No reviews yet</span>
          )}
        </div>

        <div className="mt-auto pt-3">
          <p className="break-words text-base font-bold text-[#194c35] sm:text-lg">
            D{formatPrice(product.price)}
            <span className="ml-1 text-[11px] font-normal text-[#7c897c]">
              / {product.unit}
            </span>
          </p>

          <p className="mt-1 line-clamp-1 text-[10px] text-[#819083] sm:text-xs">
            Available:{" "}
            {product.quantityAvailable ?? product.quantity ?? "Not specified"}{" "}
            {product.unit}
          </p>

          <Link
            to={`/buyer/products/${product._id}`}
            className="mt-3 block rounded-full bg-[#194c35] px-2 py-2.5 text-center text-xs font-semibold text-white transition hover:bg-[#103725] sm:text-sm"
          >
            View product
          </Link>
        </div>
      </div>
    </article>
  );
}

function BuyerMarketplace() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get("search") || "");

  useEffect(() => {
    setSearch(searchParams.get("search") || "");
  }, [searchParams]);

  const isLoggedIn = Boolean(sessionStorage.getItem("token"));

  const [selectedCategory, setSelectedCategory] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [farmerRatings, setFarmerRatings] = useState({});

  useEffect(() => {
    let active = true;

    async function loadMarketplace() {
      try {
        const [productsData, categoriesData] = await Promise.all([
          getMarketplaceProducts(),
          getCategories(),
        ]);

        if (!active) return;

        const productList = Array.isArray(productsData)
          ? productsData
          : productsData.products || [];

        setProducts(productList);

        setCategories(
          Array.isArray(categoriesData)
            ? categoriesData
            : categoriesData.categories || [],
        );

        const farmerIds = [
          ...new Set(
            productList.map((product) => product.farmer?._id).filter(Boolean),
          ),
        ];

        const results = await Promise.allSettled(
          farmerIds.map(getFarmerReviews),
        );

        if (!active) return;

        const ratings = {};

        results.forEach((result, index) => {
          if (result.status === "fulfilled") {
            ratings[farmerIds[index]] = {
              averageRating: result.value.averageRating,
              totalReviews: result.value.totalReviews,
            };
          }
        });

        setFarmerRatings(ratings);
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to load marketplace.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadMarketplace();

    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = products
    .filter((product) => {
      const term = search.trim().toLowerCase();

      const matchesSearch =
        !term ||
        product.name?.toLowerCase().includes(term) ||
        product.farmer?.name?.toLowerCase().includes(term);

      const categoryId =
        typeof product.category === "object"
          ? product.category?._id
          : product.category;

      return (
        matchesSearch && (!selectedCategory || categoryId === selectedCategory)
      );
    })
    .sort((a, b) => {
      if (sortBy === "price-low") {
        return Number(a.price) - Number(b.price);
      }

      if (sortBy === "price-high") {
        return Number(b.price) - Number(a.price);
      }

      if (sortBy === "name") {
        return a.name.localeCompare(b.name);
      }

      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });

  const formatPrice = (price) =>
    new Intl.NumberFormat("en-GM", {
      maximumFractionDigits: 2,
    }).format(Number(price) || 0);

  const getProductImage = (product) => {
    const image = product.images?.[0];

    if (!image) return null;

    const imagePath =
      typeof image === "string" ? image : image.url || image.path;

    if (!imagePath) return null;

    if (/^https?:\/\//i.test(imagePath)) {
      return imagePath;
    }

    // Set this to your backend URL if your API uses
    // a different server or port.
    const backendUrl =
      import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

    return `${backendUrl.replace(/\/$/, "")}/${imagePath.replace(/^\/+/, "")}`;
  };

  return (
    <div className="min-h-screen bg-[#faf9f4] text-[#183b2b]">
      {!isLoggedIn && <PublicNavbar />}

      <main
        id="marketplace-products"
        className="mx-auto max-w-7xl px-3 pb-12 pt-5 sm:px-6 sm:pt-8"
      >
        <h1 className="font-serif text-2xl font-semibold sm:text-3xl">
          Marketplace
        </h1>
        <section
          aria-label="Search and filter produce"
          className="mt-4 rounded-2xl border border-[#dfe7d7] bg-white p-3 sm:p-4"
        >
          <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1fr)_minmax(140px,190px)_minmax(140px,180px)] sm:gap-3">
            <input
              type="search"
              value={search}
              onChange={(event) => {
                const value = event.target.value;
                setSearch(value);
                setSearchParams(
                  (previous) => {
                    const next = new URLSearchParams(previous);
                    if (value) next.set("search", value);
                    else next.delete("search");
                    return next;
                  },
                  { replace: true },
                );
              }}
              placeholder="Search products or farmers..."
              aria-label="Search products or farmers"
              className="col-span-2 min-w-0 rounded-xl border border-[#dbe5d6] bg-white px-4 py-3 text-sm outline-none focus:border-[#77975f] md:col-span-1"
            />
            <select
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              aria-label="Filter by category"
              className="min-w-0 rounded-xl border border-[#dbe5d6] bg-white px-3 py-3 text-sm outline-none focus:border-[#77975f]"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category._id} value={category._id}>
                  {category.name}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              aria-label="Sort products"
              className="min-w-0 rounded-xl border border-[#dbe5d6] bg-white px-3 py-3 text-sm outline-none focus:border-[#77975f]"
            >
              <option value="newest">Newest first</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="name">Name: A to Z</option>
            </select>
          </div>
        </section>
        <div className="mb-3 mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-[#56735a]">
          <span role="status">
            {loading
              ? "Loading produce…"
              : error
                ? ""
                : `${filteredProducts.length} ${filteredProducts.length === 1 ? "product" : "products"}`}
          </span>
          {(search || selectedCategory || sortBy !== "newest") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSelectedCategory("");
                setSortBy("newest");
                setSearchParams(
                  (previous) => {
                    const next = new URLSearchParams(previous);
                    next.delete("search");
                    return next;
                  },
                  { replace: true },
                );
              }}
              className="font-semibold text-[#194c35] underline underline-offset-4"
            >
              Clear filters
            </button>
          )}
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="animate-pulse overflow-hidden rounded-[24px] bg-white shadow-xl"
              >
                <div className="aspect-square bg-[#e3eadf]" />
                <div className="space-y-4 p-6">
                  <div className="h-6 w-3/4 rounded bg-[#e3eadf]" />
                  <div className="h-4 w-1/2 rounded bg-[#edf1ea]" />
                  <div className="h-12 rounded bg-[#edf1ea]" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-2xl bg-white p-7 text-red-700 shadow-lg"
          >
            {error}
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="grid auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-5">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                rating={farmerRatings[product.farmer?._id]}
                imageUrl={getProductImage(product)}
                formatPrice={formatPrice}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-8 text-center shadow-lg">
            <p className="font-serif text-2xl">
              {products.length
                ? "No matching produce"
                : "No products available yet"}
            </p>
            <p className="mt-2 text-sm text-[#6c796c]">
              {products.length
                ? "Try another search or category."
                : "Check back soon for fresh listings."}
            </p>
          </div>
        )}
      </main>

      <footer className="bg-[#143C2B] px-6 py-9 text-center text-sm text-white/70">
        <span className="font-serif text-xl font-semibold text-white">
          FarmConnect
        </span>
        <p className="mt-2">Connecting farmers and buyers across The Gambia.</p>
      </footer>
    </div>
  );
}

export default BuyerMarketplace;
