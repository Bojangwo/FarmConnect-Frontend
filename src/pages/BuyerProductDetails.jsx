import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  getProductById,
  getDeliveryQuote,
  createPurchaseRequest,
  getFarmerReviews,
} from "../services/api";

function BuyerProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [quantityRequested, setQuantityRequested] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [gps, setGps] = useState(null);
  const [coordinates, setCoordinates] = useState({
    latitude: "",
    longitude: "",
  });
  function editCoordinate(key, value) {
    const next = { ...coordinates, [key]: value };
    setCoordinates(next);
    setGps(null);
    if (next.latitude.trim() && next.longitude.trim()) {
      const latitude = Number(next.latitude),
        longitude = Number(next.longitude);
      if (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        Math.abs(latitude) <= 90 &&
        Math.abs(longitude) <= 180
      )
        setGps({ latitude, longitude });
    }
  }

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState("");
  function captureLocation() {
    setGpsError("");
    setGps(null);
    setCoordinates({ latitude: "", longitude: "" });
    if (!navigator.geolocation) {
      setGpsError("GPS unavailable. Enter coordinates manually for distance pricing.");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoordinates({
          latitude: String(coords.latitude),
          longitude: String(coords.longitude),
        });
        setGps({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        });
        setGpsLoading(false);
      },
      () => {
        setGpsError(
          "Unable to obtain GPS. Enter coordinates manually or try again.",
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");
  const [farmerReviews, setFarmerReviews] = useState(null);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [now, setNow] = useState(Date.now());
  const quoteKey = JSON.stringify([id, Number(quantityRequested), gps?.latitude, gps?.longitude, deliveryAddress.trim()]);
  const validQuote = quote?.key === quoteKey && (!quote.expiresAt || Number(quote.expiresAt) > now) ? quote : null;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  async function calculateQuote() {
    if (!sessionStorage.getItem("token")) { navigate("/login"); return; }
    setQuote(null); setQuoteError(""); setQuoteLoading(true);
    try {
      const result = await getDeliveryQuote({product: product._id, quantityRequested: Number(quantityRequested), ...(gps ? {deliveryLocation: gps} : {})});
      if (![result.subtotal, result.deliveryFee, result.totalAmount].every(Number.isFinite)) throw new Error("Invalid quote response");
      setNow(Date.now()); setQuote({...result, key: quoteKey});
    } catch (err) { setQuoteError(err.message); }
    finally { setQuoteLoading(false); }
  }


  useEffect(() => {
    let active = true;

    async function loadProduct() {
      try {
        setLoading(true);
        setError("");
        setProduct(null);
        setImageFailed(false);

        const data = await getProductById(id);

        if (active) {
          setProduct(data.product || data);
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to load product.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProduct();

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    const farmerId = product?.farmer?._id;

    if (!farmerId) {
      setFarmerReviews(null);
      return;
    }

    let active = true;

    async function loadReviews() {
      try {
        setReviewsLoading(true);
        setReviewsError("");
        setFarmerReviews(null);

        const data = await getFarmerReviews(farmerId);

        if (active) setFarmerReviews(data);
      } catch (err) {
        if (active) {
          setReviewsError(err.message || "Unable to load customer reviews.");
        }
      } finally {
        if (active) setReviewsLoading(false);
      }
    }

    loadReviews();

    return () => {
      active = false;
    };
  }, [product?.farmer?._id]);

  const formatPrice = (value) =>
    new Intl.NumberFormat("en-GM", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);

  const getProductImage = (item) => {
    const image = item?.images?.[0];

    if (!image) return null;

    const imagePath =
      typeof image === "string" ? image : image.url || image.path;

    if (!imagePath) return null;

    if (/^https?:\/\//i.test(imagePath)) {
      return imagePath;
    }

    const backendUrl =
      import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

    return `${backendUrl.replace(/\/$/, "")}/${imagePath.replace(/^\/+/, "")}`;
  };

  async function handlePurchaseRequest(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    const token = sessionStorage.getItem("token");
    const storedUser = sessionStorage.getItem("user");

    if (!token || !storedUser) {
      navigate("/login");
      return;
    }

    let user;

    try {
      user = JSON.parse(storedUser);
    } catch {
      navigate("/login");
      return;
    }

    if (!["buyer", "farmer"].includes(user.role)) {
      setError("Only buyer and farmer accounts can submit purchase requests.");
      return;
    }

    const productFarmerId =
      typeof product.farmer === "object" ? product.farmer?._id : product.farmer;

    if (
      user.role === "farmer" &&
      String(productFarmerId) === String(user._id || user.id)
    ) {
      setError("You cannot purchase your own product.");
      return;
    }

    const quantity = Number(quantityRequested);
    const available = Number(
      product.quantityAvailable ?? product.quantity ?? 0,
    );

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError("Please enter a valid quantity greater than zero.");
      return;
    }

    if (quantity > available) {
      setError("Requested quantity exceeds available stock.");
      return;
    }

    if (!gps && (coordinates.latitude.trim() || coordinates.longitude.trim())) {
      setError(
        "Enter valid latitude and longitude or clear both fields to use an address.",
      );
      return;
    }
    if (!gps && !deliveryAddress.trim()) {
      setError("Please enter your delivery address.");
      return;
    }

    if (deliveryAddress.trim().length > 300) {
      setError("Delivery address cannot exceed 300 characters.");
      return;
    }

    if (!validQuote || (validQuote.expiresAt && Number(validQuote.expiresAt) <= Date.now())) {
      setError("Calculate a fresh delivery quote before placing your order."); return;
    }
    try {
      setSubmitting(true);

      await createPurchaseRequest({
        product: product._id,
        quantityRequested: quantity,
        deliveryAddress: deliveryAddress.trim(),
        ...(gps ? { deliveryLocation: gps } : {}),
        message: message.trim(),
        quoteToken: validQuote.quoteToken,
      });

      setSuccess("Order placed! Complete payment within 24 hours.");
      setGps(null);
      navigate("/buyer/orders");
      setQuantityRequested("");
      setDeliveryAddress("");
      setMessage("");
    } catch (err) {
      setQuote(null);
      setError(err.message || "Unable to send purchase request.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F4] px-6 py-14">
        <div className="mx-auto max-w-7xl animate-pulse">
          <div className="mb-8 h-5 w-40 rounded bg-gray-200" />
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="h-[460px] rounded-3xl bg-[#E5EADD]" />
            <div className="space-y-6 rounded-3xl bg-white p-8">
              <div className="h-10 w-3/4 rounded bg-gray-200" />
              <div className="h-7 w-1/3 rounded bg-gray-200" />
              <div className="h-24 rounded bg-gray-100" />
              <div className="h-36 rounded bg-gray-100" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F4] px-6 text-center">
        <h1 className="font-serif text-3xl text-[#183B2B]">
          Product unavailable
        </h1>
        <p className="mt-4 text-gray-500">
          {error || "We couldn't find this product."}
        </p>
        <Link
          to="/buyer/marketplace"
          className="mt-7 rounded-full bg-[#194C35] px-7 py-3 text-white"
        >
          Return to Marketplace
        </Link>
      </div>
    );
  }

  const category =
    typeof product.category === "object"
      ? product.category?.name
      : product.category;

  const farmer =
    typeof product.farmer === "object" ? product.farmer?.name : "Local Farmer";

  const location =
    [product.location?.city, product.location?.region]
      .filter(Boolean)
      .join(", ") || "Location not specified";

  const availableQuantity = Number(
    product.quantityAvailable ?? product.quantity ?? 0,
  );

  const imageUrl = getProductImage(product);

  const estimatedSubtotal =
    Number(quantityRequested) > 0
      ? Number(quantityRequested) * Number(product.price)
      : 0;

  return (
    <div className="min-h-screen bg-[#FAF9F4] text-[#183B2B]">
      {/* Page introduction */}
      <section className="border-b border-[#E4E9DE] bg-[#F0F2E8]">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-10">
          <Link
            to="/buyer/marketplace"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#507459] transition hover:text-[#194C35]"
          >
            ← Back to Marketplace
          </Link>

          <p className="hidden sm:block mt-8 text-xs font-bold uppercase tracking-[0.25em] text-[#77975F]">
            Fresh from our farmers
          </p>

          <h1 className="hidden sm:block mt-3 font-serif text-4xl font-semibold sm:text-5xl">
            {product.name}
          </h1>

          <p className="hidden sm:block mt-3 text-[#728073]">
            Home / Marketplace / {product.name}
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-12 lg:py-16">
        {/* Product overview */}
        <div className="grid grid-cols-2 gap-3 sm:gap-9 items-start">
          {/* Product image */}
          <div className="overflow-hidden rounded-[28px] border border-[#E3E9DC] bg-[#E9EEE2] shadow-sm">
            <div className="relative aspect-square">
              {imageUrl && !imageFailed ? (
                <img
                  src={imageUrl}
                  alt={product.name}
                  className="h-full w-full object-cover"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#E8EEE0] px-6 text-center">
                  <span className="text-6xl">🌿</span>
                  <p className="text-sm text-[#789075]">
                    Product photograph unavailable
                  </p>
                </div>
              )}

              <span className="hidden sm:block absolute left-5 top-5 rounded-full bg-white/95 px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#27563A] shadow-sm">
                Farm fresh
              </span>
            </div>

            <div className="hidden sm:flex items-center justify-center gap-3 border-t border-[#E3E9DC] bg-white px-6 py-5 text-sm text-[#5B755E]">
              <span>🌱</span>
              <span>Fresh produce from local farmers</span>
            </div>
          </div>

          {/* Product information */}
          <div className="lg:py-4">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#78965D]">
              {category || "Farm Produce"}
            </p>

            <h2 className="mt-2 break-words font-serif text-xl font-semibold leading-tight sm:text-5xl">
              {product.name}
            </h2>

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <p className="text-xl sm:text-3xl font-bold text-[#1A6542]">
                D{formatPrice(product.price)}
                <span className="ml-2 text-base font-normal text-[#7A877D]">
                  / {product.unit}
                </span>
              </p>

              <span
                className={`rounded-full px-4 py-2 text-xs font-semibold ${
                  availableQuantity > 0
                    ? "bg-[#E5F1DC] text-[#477341]"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {availableQuantity > 0 ? "In Stock" : "Out of Stock"}
              </span>
            </div>
          </div>
          <div className="col-span-2 min-w-0">
            <div className="my-4 h-px bg-[#E1E7DB]" />

            <h3 className="font-serif text-xl font-semibold">
              About this product
            </h3>

            <p className="mt-3 leading-8 text-[#68786C]">
              {product.description || "No description available."}
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E3E9DD] bg-white p-5">
                <p className="text-xs uppercase tracking-wider text-[#819083]">
                  Farmer
                </p>
                <p className="mt-2 font-semibold text-[#254D36]">
                  {farmer || "Local Farmer"}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E3E9DD] bg-white p-5">
                <p className="text-xs uppercase tracking-wider text-[#819083]">
                  Farm Location
                </p>
                <p className="mt-2 font-semibold text-[#254D36]">{location}</p>
              </div>

              <div className="rounded-2xl border border-[#E3E9DD] bg-white p-5">
                <p className="text-xs uppercase tracking-wider text-[#819083]">
                  Available Quantity
                </p>
                <p className="mt-2 font-semibold text-[#254D36]">
                  {availableQuantity} {product.unit}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E3E9DD] bg-white p-5">
                <p className="text-xs uppercase tracking-wider text-[#819083]">
                  Farmer Rating
                </p>
                <p className="mt-2 font-semibold text-[#254D36]">
                  {farmerReviews?.totalReviews > 0
                    ? `★ ${farmerReviews.averageRating}/5 (${farmerReviews.totalReviews})`
                    : "No reviews yet"}
                </p>
              </div>
            </div>

            <div className="mt-7 rounded-2xl bg-[#E9F0E2] px-6 py-5">
              <p className="font-semibold text-[#27583B]">
                🌾 Supporting local agriculture
              </p>
              <p className="mt-2 text-sm leading-7 text-[#647765]">
                Connect directly with farmers and request fresh produce through
                FarmConnect.
              </p>
            </div>
          </div>
        </div>

        {/* Purchase request */}
        <section
          id="request-purchase"
          className="mt-6 sm:mt-16 grid overflow-hidden rounded-[28px] border border-[#E3E9DD] bg-white shadow-sm max-w-3xl mx-auto"
        >
          <div className="p-7 sm:p-10 lg:p-12">
            <h3 className="font-serif text-3xl font-semibold">Place Order</h3>

            <p className="mt-3 text-sm leading-7 text-[#788579]">
              Choose your quantity and delivery destination. Pay within 24
              hours.
            </p>

            {error && (
              <p
                role="alert"
                className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            {success && (
              <div
                role="status"
                className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
              >
                <p className="font-bold">✓ Order placed!</p>
                <p className="mt-1">{success}</p>
                <Link
                  to="/buyer/orders"
                  className="mt-3 inline-block font-semibold underline"
                >
                  View My Orders
                </Link>
              </div>
            )}

            <form onSubmit={handlePurchaseRequest} className="mt-8 space-y-6">
              <div>
                <label
                  htmlFor="purchase-quantity"
                  className="mb-2 block text-sm font-semibold"
                >
                  Quantity ({product.unit})
                </label>

                <input
                  id="purchase-quantity"
                  type="number"
                  min="0.01"
                  step="any"
                  max={availableQuantity}
                  required
                  value={quantityRequested}
                  onChange={(e) => setQuantityRequested(e.target.value)}
                  placeholder="How much would you like?"
                  className="w-full rounded-xl border border-[#DFE7DB] bg-[#FAFBF8] px-4 py-4 outline-none transition focus:border-[#77975F] focus:ring-2 focus:ring-[#77975F]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="purchase-address"
                  className="mb-2 block text-sm font-semibold"
                >
                  {gps
                    ? "Delivery instructions (optional)"
                    : "Delivery address"}
                </label>

                <div className="mb-4 space-y-3 rounded-xl border border-[#DFE7DB] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="font-semibold text-[#194C35]">
                      Delivery location
                    </h4>
                    <button
                      type="button"
                      disabled={gpsLoading || submitting}
                      onClick={captureLocation}
                      className="rounded-full border border-[#CBDAC4] bg-[#F2F6EE] px-4 py-2 text-sm font-semibold text-[#194C35]"
                    >
                      {gpsLoading
                        ? "Detecting location..."
                        : "Use my current location"}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {["longitude", "latitude"].map((key) => (
                      <label key={key} className="text-sm capitalize">
                        {key}
                        <input
                          type="number"
                          step="any"
                          min={key === "latitude" ? -90 : -180}
                          max={key === "latitude" ? 90 : 180}
                          value={coordinates[key]}
                          disabled={gpsLoading || submitting}
                          onChange={(e) => editCoordinate(key, e.target.value)}
                          className="mt-2 w-full rounded-xl border border-[#DFE7DB] px-3 py-3"
                        />
                      </label>
                    ))}
                  </div>
                  {gps && (
                    <p className="text-xs text-green-800">
                      Coordinates ready. Confirm your delivery destination.
                      {Number.isFinite(gps.accuracy)
                        ? ` GPS accuracy about ${Math.round(gps.accuracy)} m.`
                        : ""}
                    </p>
                  )}
                  {gpsError && (
                    <p role="alert" className="text-xs text-amber-800">
                      {gpsError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={gpsLoading || submitting}
                    onClick={() => {
                      setGps(null);
                      setCoordinates({ latitude: "", longitude: "" });
                    }}
                    className="text-xs underline text-[#194C35]"
                  >
                    Clear coordinates (fixed pricing only)
                  </button>
                </div>
                <textarea
                  id="purchase-address"
                  required={!gps}
                  maxLength={300}
                  rows={3}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder={
                    gps
                      ? "Nearby landmark or gate"
                      : "Enter your delivery location"
                  }
                  className="w-full resize-y rounded-xl border border-[#DFE7DB] bg-[#FAFBF8] px-4 py-4 outline-none transition focus:border-[#77975F] focus:ring-2 focus:ring-[#77975F]/15"
                />
                <p className="mt-2 text-right text-xs text-gray-400">
                  {deliveryAddress.length}/300
                </p>
              </div>

              <div>
                <label
                  htmlFor="purchase-message"
                  className="mb-2 block text-sm font-semibold"
                >
                  Message to Farmer
                  <span className="ml-2 font-normal text-gray-400">
                    (Optional)
                  </span>
                </label>

                <textarea
                  id="purchase-message"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Any special instructions?"
                  className="w-full resize-y rounded-xl border border-[#DFE7DB] bg-[#FAFBF8] px-4 py-4 outline-none transition focus:border-[#77975F] focus:ring-2 focus:ring-[#77975F]/15"
                />
              </div>

              <div className="rounded-2xl bg-[#F1F5EB] p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-[#718073]">
                    Estimated product subtotal
                  </span>
                  <span className="text-xl font-bold text-[#1A6542]">
                    D{formatPrice(estimatedSubtotal)}
                  </span>
                </div>

                <button type="button" onClick={calculateQuote} disabled={quoteLoading || submitting || gpsLoading || Number(quantityRequested) < 0.01 || Number(quantityRequested) > availableQuantity || !Number.isFinite(Number(quantityRequested))} className="mt-4 w-full rounded-full border border-[#194C35] px-4 py-3 font-semibold text-[#194C35] disabled:opacity-50">{quoteLoading ? "Calculating..." : "Calculate delivery fee"}</button>
                {quoteError && <p role="alert" className="mt-3 text-sm text-red-700">{quoteError}</p>}
                {validQuote ? <div className="mt-4 space-y-2 text-sm" aria-live="polite">
                  <div className="flex justify-between"><span>Product subtotal</span><strong>D{formatPrice(validQuote.subtotal)}</strong></div>
                  {validQuote.deliveryPricing?.mode === "distance" && <div className="flex justify-between"><span>Road distance</span><strong>{(validQuote.deliveryPricing.distanceMeters / 1000).toFixed(2)} km</strong></div>}
                  <div className="flex justify-between"><span>Delivery fee</span><strong>D{formatPrice(validQuote.deliveryFee)}</strong></div>
                  <div className="flex justify-between border-t pt-3 text-lg"><strong>Total amount</strong><strong>D{formatPrice(validQuote.totalAmount)}</strong></div>
                  {validQuote.expiresAt && <p className="text-xs">Quote valid for {Math.max(0, Math.ceil((Number(validQuote.expiresAt)-now)/1000))} seconds.</p>}
                </div> : <p className="mt-2 text-xs text-[#718073]">Calculate your delivery fee before ordering. Distance pricing requires valid coordinates. Recalculate after changing quantity or destination.</p>}
              </div>

              <button
                type="submit"
                disabled={submitting || gpsLoading || quoteLoading || !validQuote || availableQuantity <= 0}
                className="w-full rounded-full bg-[#194C35] px-6 py-4 font-bold text-white transition hover:bg-[#103725] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting
                  ? "Placing Order..."
                  : availableQuantity <= 0
                    ? "Currently Out of Stock"
                    : "Place Order"}
              </button>
            </form>
          </div>
        </section>

        {/* Farmer reviews */}
        <section className="mt-16">
          <div className="mb-8">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#77975F]">
              From our community
            </p>

            <h2 className="mt-3 font-serif text-4xl font-semibold">
              Customer Reviews
            </h2>

            <p className="mt-3 text-[#718073]">
              Experiences shared by buyers who have purchased from this farmer.
            </p>
          </div>

          {reviewsLoading && (
            <p className="rounded-2xl bg-white p-6 text-gray-500">
              Loading customer reviews...
            </p>
          )}

          {reviewsError && (
            <p role="alert" className="rounded-2xl bg-red-50 p-5 text-red-700">
              {reviewsError}
            </p>
          )}

          {!reviewsLoading && !reviewsError && farmerReviews && (
            <div className="grid gap-7 lg:grid-cols-[300px_1fr]">
              <div className="h-fit rounded-3xl bg-[#E9F0E2] p-8">
                <p className="text-xs font-bold uppercase tracking-wider text-[#718B64]">
                  Farmer's overall rating
                </p>

                {farmerReviews.totalReviews > 0 ? (
                  <>
                    <p className="mt-5 font-serif text-6xl font-semibold text-[#194C35]">
                      {farmerReviews.averageRating}
                      <span className="text-2xl text-[#80947C]">/5</span>
                    </p>

                    <p className="mt-3 text-xl text-[#C18C37]">★★★★★</p>
                  </>
                ) : (
                  <p className="mt-5 font-serif text-2xl text-[#194C35]">
                    Not yet rated
                  </p>
                )}

                <p className="mt-4 text-sm text-[#70816E]">
                  Based on {farmerReviews.totalReviews} customer{" "}
                  {farmerReviews.totalReviews === 1 ? "review" : "reviews"}
                </p>
              </div>

              <div className="space-y-5">
                {farmerReviews.reviews?.length === 0 ? (
                  <div className="rounded-3xl border border-[#E3E9DD] bg-white p-10 text-center">
                    <h3 className="font-serif text-2xl">
                      Be part of the story
                    </h3>
                    <p className="mt-3 text-gray-500">
                      This farmer hasn't received any reviews yet.
                    </p>
                  </div>
                ) : (
                  farmerReviews.reviews?.map((review) => (
                    <article
                      key={review._id}
                      className="rounded-3xl border border-[#E3E9DD] bg-white p-7 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="font-semibold text-[#254D36]">
                            {review.buyer?.name || "Customer"}
                          </p>
                          <p className="mt-1 text-xs text-gray-400">
                            {new Date(review.createdAt).toLocaleDateString()}
                          </p>
                        </div>

                        <p
                          className="text-lg text-[#C18C37]"
                          aria-label={`${review.rating} out of 5 stars`}
                        >
                          {"★".repeat(review.rating)}
                          {"☆".repeat(5 - review.rating)}
                        </p>
                      </div>

                      <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-[#78965D]">
                        Purchased: {review.product?.name || "Farm product"}
                      </p>

                      {review.comment && (
                        <p className="mt-3 leading-8 text-[#647366]">
                          {review.comment}
                        </p>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          )}
        </section>

        {/* Closing banner */}
        <div className="mt-16 rounded-3xl bg-[#E9F0E2] px-8 py-10 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-[#78965D]">
            FarmConnect
          </p>
          <h3 className="mt-3 font-serif text-3xl font-semibold">
            Fresh food. Stronger communities.
          </h3>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[#718073]">
            Every connection helps create more opportunities for farmers and
            buyers across The Gambia.
          </p>
        </div>
      </main>
    </div>
  );
}

export default BuyerProductDetails;
