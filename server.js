const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Load sales data from JSON file
const salesData = JSON.parse(
  fs.readFileSync(path.join(__dirname, "sales.json"), "utf8"),
);

// Helper: filter data by state and date range
function filterData(state, fromDate, toDate) {
  return salesData.filter((item) => {
    const matchState = !state || item.State === state;
    const orderDate = new Date(item["Order Date"]);
    const matchFrom = !fromDate || orderDate >= new Date(fromDate);
    const matchTo = !toDate || orderDate <= new Date(toDate);
    return matchState && matchFrom && matchTo;
  });
}

// ─── REQUIRED: GET /api/states ───────────────────────────────────────────────
// Returns sorted list of unique states
app.get("/api/states", (req, res) => {
  const states = [...new Set(salesData.map((item) => item.State))].sort();
  res.json({ states });
});

// ─── REQUIRED: GET /api/dates?state=California ───────────────────────────────
// Returns min and max order dates for a given state
app.get("/api/dates", (req, res) => {
  const { state } = req.query;
  const filtered = state
    ? salesData.filter((item) => item.State === state)
    : salesData;

  if (filtered.length === 0) {
    return res.status(404).json({ error: "No data found for the given state" });
  }

  const dates = filtered.map((item) => new Date(item["Order Date"]));
  const minDate = new Date(Math.min(...dates)).toISOString().split("T")[0];
  const maxDate = new Date(Math.max(...dates)).toISOString().split("T")[0];

  res.json({ minDate, maxDate });
});

// ─── BONUS: GET /api/dashboard?state=California&from=2014-01-01&to=2017-12-31 ──
// Returns aggregated data for cards and charts
app.get("/api/dashboard", (req, res) => {
  const { state, from, to } = req.query;
  const filtered = filterData(state, from, to);

  if (filtered.length === 0) {
    return res.json({
      cards: {
        totalSales: 0,
        totalQuantity: 0,
        discountPercentage: 0,
        totalProfit: 0,
        totalOrders: 0,
      },
      salesByCategory: [],
      salesBySegment: [],
      salesOverTime: [],
      topProducts: [],
      profitBySubCategory: [],
      salesBySubCategory: [],
      salesByRegion: [],
      salesByCity: [],
      salesByProduct: [],
      salesByShipMode: [],
    });
  }

  // ── Summary Cards ──
  const totalSales = filtered.reduce((sum, item) => sum + item.Sales, 0);
  const totalProfit = filtered.reduce((sum, item) => sum + item.Profit, 0);
  const totalQuantity = filtered.reduce((sum, item) => sum + item.Quantity, 0);
  const totalDiscount = filtered.reduce(
    (sum, item) => sum + (item.Discount || 0),
    0,
  );
  const discountPercentage =
    totalSales > 0 ? (totalDiscount / totalSales) * 100 : 0;
  const uniqueOrders = new Set(filtered.map((item) => item["Order ID"])).size;

  // ── Sales by Category ──
  const categoryMap = {};
  filtered.forEach((item) => {
    categoryMap[item.Category] = (categoryMap[item.Category] || 0) + item.Sales;
  });
  const salesByCategory = Object.entries(categoryMap)
    .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);

  // ── Sales by Segment ──
  const segmentMap = {};
  filtered.forEach((item) => {
    segmentMap[item.Segment] = (segmentMap[item.Segment] || 0) + item.Sales;
  });
  const salesBySegment = Object.entries(segmentMap)
    .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);

  // ── Sales Over Time (Monthly) ──
  const monthMap = {};
  filtered.forEach((item) => {
    const d = item["Order Date"].substring(0, 7); // YYYY-MM
    if (!monthMap[d]) monthMap[d] = { sales: 0, profit: 0 };
    monthMap[d].sales += item.Sales;
    monthMap[d].profit += item.Profit;
  });
  const salesOverTime = Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, data]) => ({
      month,
      sales: parseFloat(data.sales.toFixed(2)),
      profit: parseFloat(data.profit.toFixed(2)),
    }));

  // ── Top 5 Products by Sales ──
  const productMap = {};
  filtered.forEach((item) => {
    const name =
      item["Product Name"].substring(0, 30) +
      (item["Product Name"].length > 30 ? "..." : "");
    productMap[name] = (productMap[name] || 0) + item.Sales;
  });
  const topProducts = Object.entries(productMap)
    .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  // ── Sales by Product (All Products) ──
  const salesByProduct = Object.entries(productMap)
    .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);

  // ── Profit by Sub-Category ──
  const subCatMap = {};
  filtered.forEach((item) => {
    subCatMap[item["Sub-Category"]] =
      (subCatMap[item["Sub-Category"]] || 0) + item.Profit;
  });
  const profitBySubCategory = Object.entries(subCatMap)
    .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);

  // ── Sales by Sub-Category ──
  const subCatSalesMap = {};
  filtered.forEach((item) => {
    subCatSalesMap[item["Sub-Category"]] =
      (subCatSalesMap[item["Sub-Category"]] || 0) + item.Sales;
  });
  const salesBySubCategory = Object.entries(subCatSalesMap)
    .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);

  // ── Sales by Region ──
  const regionMap = {};
  filtered.forEach((item) => {
    regionMap[item.Region] = (regionMap[item.Region] || 0) + item.Sales;
  });
  const salesByRegion = Object.entries(regionMap)
    .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);

  // ── Sales by City ──
  const cityMap = {};
  filtered.forEach((item) => {
    cityMap[item.City] = (cityMap[item.City] || 0) + item.Sales;
  });
  const salesByCity = Object.entries(cityMap)
    .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);

  // ── Sales by Ship Mode ──
  const shipMap = {};
  filtered.forEach((item) => {
    shipMap[item["Ship Mode"]] = (shipMap[item["Ship Mode"]] || 0) + item.Sales;
  });
  const salesByShipMode = Object.entries(shipMap).map(([name, value]) => ({
    name,
    value: parseFloat(value.toFixed(2)),
  }));

  res.json({
    cards: {
      totalSales: parseFloat(totalSales.toFixed(2)),
      totalQuantity,
      discountPercentage: parseFloat(discountPercentage.toFixed(2)),
      totalProfit: parseFloat(totalProfit.toFixed(2)),
      totalOrders: uniqueOrders,
    },
    salesByCategory,
    salesBySegment,
    salesOverTime,
    topProducts,
    profitBySubCategory,
    salesBySubCategory,
    salesByRegion,
    salesByCity,
    salesByProduct,
    salesByShipMode,
  });
});

// ─── Health check ─────────────────────────────────────────────────────────────
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", records: salesData.length });
});

app.listen(PORT, () => {
  console.log(`✅ Sales Dashboard API running on http://localhost:${PORT}`);
  console.log(`   Loaded ${salesData.length} sales records`);
});
