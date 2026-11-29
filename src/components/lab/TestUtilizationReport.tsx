import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  FileText,
  Printer,
  Download,
  Calendar,
  Layers,
  Search,
  TrendingUp,
  FileSpreadsheet,
  CheckCircle2,
  Activity,
  BarChart3
} from "lucide-react";
import {
  format,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfDay,
  endOfDay
} from "date-fns";
import { generateTestUtilizationPDF, type TestUtilizationItem } from "@/utils/testUtilizationPdfGenerator";
import { toast } from "sonner";

type PresetRange = "prev3months" | "thisMonth" | "lastMonth" | "prev6months" | "custom";
type CategoryFilter = "hormone_special" | "routine_hematology" | "serology_infectious" | "all";

// Known test categories
const HORMONE_SPECIAL_TESTS = [
  "BETA HCG", "B-HCG", "LH", "FSH", "TSH", "TFT'S", "T3", "T4", "FREE T3", "FREE T4",
  "TROP I", "TROPONIN-I", "TROP T", "TESTOSTERONE", "PROLACTIN (LEVEL)", "PROLACTIN",
  "HBA1C (GLYCOCYLATED HB)", "HBA1C", "CRP QUANTITATIVE", "SERUM FERRITIN",
  "VITAMIN-D", "AMH", "URIC ACID", "S. CALCIUM", "S. CREATININE", "BLOOD UREA",
  "S. CHOLESTEROL", "LIPIDS PROFILE", "LFT'S", "RFT'S", "TOXOPLASMA ELISA", "RUBELLA ELISA"
];

const ROUTINE_HEMATOLOGY_TESTS = [
  "CBC", "CBC (COMPLETE BLOOD COUNT)", "RBS", "FBS", "HB%", "ESR", "BLOOD GROUP",
  "URINE R/E", "URINE ALBUMIN", "URINE PREGNANCY", "PT/APTT/INR", "PT/APTT",
  "BT/CT", "CROSS MATCH", "SEMEN ANALYSIS", "STOOL R/E"
];

const SEROLOGY_INFECTIOUS_TESTS = [
  "VIRALPROFIL", "VIRAL PROFILE", "HBS", "HCV", "HIV", "HBS AG ELISA",
  "ANTI-HCV ELISA", "DENGUE NS1", "DENGUE AB", "TYPHOID TEST", "WIDAL TEST",
  "MP", "MALARIAL PARASITE", "H.PYLORI (BLOOD)", "H.PYLORI (FECAL)",
  "BRUCELLOSIS", "RA FACTOR", "ASO", "ASO TITRE", "CMV ELISA"
];

function parseTestsFromDescription(desc: string): string[] {
  if (!desc) return [];
  const clean = String(desc)
    .replace(/^Lab\s*Tests?:\s*/i, "")
    .replace(/^Lab:\s*/i, "")
    .split(/\s*\[/)[0];
  return clean
    .split(",")
    .map((t) => t.trim().toUpperCase())
    .filter((t) => t && t !== "RETURN" && t !== "N/A" && t !== "LAB TEST");
}

export function TestUtilizationReport() {
  const [preset, setPreset] = useState<PresetRange>("prev3months");
  const [category, setCategory] = useState<CategoryFilter>("hormone_special");
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);

  // Custom date pickers
  const now = new Date();
  const defaultCustomFrom = format(startOfMonth(subMonths(now, 2)), "yyyy-MM-dd");
  const defaultCustomTo = format(endOfMonth(now), "yyyy-MM-dd");
  const [customFrom, setCustomFrom] = useState(defaultCustomFrom);
  const [customTo, setCustomTo] = useState(defaultCustomTo);

  // 1. Calculate Date Range & Month Buckets
  const handlePresetChange = (v: PresetRange) => {
    setPreset(v);
    if (v === "prev3months") {
      setCustomFrom(format(startOfMonth(subMonths(now, 2)), "yyyy-MM-dd"));
      setCustomTo(format(endOfMonth(now), "yyyy-MM-dd"));
    } else if (v === "thisMonth") {
      setCustomFrom(format(startOfMonth(now), "yyyy-MM-dd"));
      setCustomTo(format(endOfMonth(now), "yyyy-MM-dd"));
    } else if (v === "lastMonth") {
      setCustomFrom(format(startOfMonth(subMonths(now, 1)), "yyyy-MM-dd"));
      setCustomTo(format(endOfMonth(subMonths(now, 1)), "yyyy-MM-dd"));
    } else if (v === "prev6months") {
      setCustomFrom(format(startOfMonth(subMonths(now, 5)), "yyyy-MM-dd"));
      setCustomTo(format(endOfMonth(now), "yyyy-MM-dd"));
    }
  };

  const handleFromChange = (val: string) => {
    setCustomFrom(val);
    setPreset("custom");
  };

  const handleToChange = (val: string) => {
    setCustomTo(val);
    setPreset("custom");
  };

  const { startDate, endDate, dateRangeStr, periodLabel, monthKeys, monthLabels } = useMemo(() => {
    const s = customFrom && !isNaN(new Date(`${customFrom}T00:00:00`).getTime())
      ? startOfDay(new Date(`${customFrom}T00:00:00`))
      : startOfMonth(subMonths(now, 2));

    const e = customTo && !isNaN(new Date(`${customTo}T23:59:59`).getTime())
      ? endOfDay(new Date(`${customTo}T23:59:59`))
      : endOfMonth(now);

    let pLabel = "FOR SELECTED PERIOD";
    if (preset === "prev3months") {
      pLabel = "FOR PREVIOUS THREE MONTHS";
    } else if (preset === "thisMonth") {
      pLabel = "FOR CURRENT MONTH";
    } else if (preset === "lastMonth") {
      pLabel = "FOR LAST MONTH";
    } else if (preset === "prev6months") {
      pLabel = "FOR PREVIOUS SIX MONTHS";
    }

    const rangeStr = `(${format(s, "dd-MM-yyyy")} to ${format(e, "dd-MM-yyyy")})`;

    // Generate month buckets
    const mKeys: string[] = [];
    const mLabels: string[] = [];
    let cur = new Date(s);
    while (cur <= e) {
      const k = format(cur, "yyyy-MM");
      if (!mKeys.includes(k)) {
        mKeys.push(k);
        mLabels.push(format(cur, "MMM yyyy"));
      }
      cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
    }

    return {
      startDate: s.toISOString(),
      endDate: e.toISOString(),
      dateRangeStr: rangeStr,
      periodLabel: pLabel,
      monthKeys: mKeys,
      monthLabels: mLabels,
    };
  }, [preset, customFrom, customTo]);

  // 2. Fetch Data from Supabase
  const { data: rawInvoices, isLoading } = useQuery({
    queryKey: ["lab_test_utilization", startDate, endDate],
    staleTime: 60_000,
    queryFn: async () => {
      const FETCH = 1000;
      let from = 0;
      const all: { id: string; description: string; created_at: string }[] = [];

      while (true) {
        const { data, error } = await supabase
          .from("invoices")
          .select("id, description, created_at")
          .eq("status", "paid")
          .or("invoice_number.like.LAB-%,invoice_number.like.PATH-INV-%")
          .gte("created_at", startDate)
          .lte("created_at", endDate)
          .order("created_at", { ascending: true })
          .range(from, from + FETCH - 1);

        if (error) throw error;
        if (!data || data.length === 0) break;
        all.push(...data);
        if (data.length < FETCH) break;
        from += FETCH;
      }

      return all;
    },
  });

  // 3. Aggregate Test Counts by Month and Total
  const { tableItems, totalProcedures, topTest, numMonths } = useMemo(() => {
    const invoices = rawInvoices || [];
    const testCountsByMonth: Record<string, Record<string, number>> = {};
    const totalCounts: Record<string, number> = {};

    monthKeys.forEach((m) => {
      testCountsByMonth[m] = {};
    });

    invoices.forEach((inv) => {
      const mKey = format(new Date(inv.created_at), "yyyy-MM");
      const tests = parseTestsFromDescription(inv.description);

      tests.forEach((t) => {
        totalCounts[t] = (totalCounts[t] || 0) + 1;
        if (testCountsByMonth[mKey]) {
          testCountsByMonth[mKey][t] = (testCountsByMonth[mKey][t] || 0) + 1;
        }
      });
    });

    // Filter tests by selected category
    const activeNumMonths = Math.max(1, monthKeys.length);
    let allTestNames = Object.keys(totalCounts);

    if (category === "hormone_special") {
      allTestNames = allTestNames.filter((name) =>
        HORMONE_SPECIAL_TESTS.some((h) => name.includes(h) || h.includes(name))
      );
    } else if (category === "routine_hematology") {
      allTestNames = allTestNames.filter((name) =>
        ROUTINE_HEMATOLOGY_TESTS.some((h) => name.includes(h) || h.includes(name))
      );
    } else if (category === "serology_infectious") {
      allTestNames = allTestNames.filter((name) =>
        SEROLOGY_INFECTIOUS_TESTS.some((h) => name.includes(h) || h.includes(name))
      );
    }

    // Sort by total usage descending
    allTestNames.sort((a, b) => totalCounts[b] - totalCounts[a]);

    // Apply text search
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      allTestNames = allTestNames.filter((t) => t.toLowerCase().includes(q));
    }

    // Build items with serial numbers
    const items: (TestUtilizationItem & { monthCounts: Record<string, number> })[] = allTestNames.map(
      (name, idx) => {
        const total = totalCounts[name] || 0;
        const monthlyUsage = Math.round(total / activeNumMonths);
        const mCounts: Record<string, number> = {};
        monthKeys.forEach((m) => {
          mCounts[m] = testCountsByMonth[m]?.[name] || 0;
        });

        return {
          serial: idx + 1,
          testName: name,
          monthCounts: mCounts,
          totalCount: total,
          monthlyUsage,
        };
      }
    );

    const totalProcs = items.reduce((sum, item) => sum + item.totalCount, 0);
    const top = items.length > 0 ? `${items[0].testName} (${items[0].monthlyUsage}/mo)` : "—";

    return {
      tableItems: items,
      totalProcedures: totalProcs,
      topTest: top,
      numMonths: activeNumMonths,
    };
  }, [rawInvoices, monthKeys, category, search]);

  // Title description for PDF
  const categoryTitle = useMemo(() => {
    switch (category) {
      case "hormone_special":
        return "SPECIAL CHEMISTRY & HORMONE PROFILE";
      case "routine_hematology":
        return "ROUTINE HEMATOLOGY & CLINICAL PATHOLOGY";
      case "serology_infectious":
        return "SEROLOGY & INFECTIOUS DISEASE PROFILE";
      case "all":
      default:
        return "LABORATORY TESTS";
    }
  }, [category]);

  const handlePrint = async (download = false) => {
    if (tableItems.length === 0) {
      toast.error("No test data found for the selected period");
      return;
    }
    setExporting(true);
    try {
      await generateTestUtilizationPDF({
        title: "STATISTICAL DATA OF MONTHLY LABORATORY TESTS",
        categoryName: categoryTitle,
        periodLabel,
        dateRangeStr,
        items: tableItems,
        download,
      });
      toast.success(download ? "PDF report downloaded" : "Report opened for printing");
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate report PDF");
    } finally {
      setExporting(false);
    }
  };

  const handleExportCSV = () => {
    if (tableItems.length === 0) {
      toast.error("No data to export");
      return;
    }
    const headers = ["S.NO", "TEST", ...monthLabels, "TOTAL COUNT", "ESTIMATED MONTHLY USAGE"];
    const rows = tableItems.map((item) => [
      item.serial,
      `"${item.testName}"`,
      ...monthKeys.map((m) => item.monthCounts[m] || 0),
      item.totalCount,
      item.monthlyUsage,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `SWHC_Lab_Utilization_${format(now, "yyyyMMdd")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("CSV exported successfully");
  };

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-l-4 border-l-blue-600 shadow-sm">
          <CardContent className="pt-6 flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-2.5">
              <Activity className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-medium">Total Test Procedures</div>
              <div className="text-2xl font-bold text-gray-900">
                {isLoading ? "…" : totalProcedures.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground">{periodLabel}</div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-emerald-600 shadow-sm">
          <CardContent className="pt-6 flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-2.5">
              <BarChart3 className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-medium">Est. Monthly Average</div>
              <div className="text-2xl font-bold text-gray-900">
                {isLoading ? "…" : Math.round(totalProcedures / numMonths).toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground">across {numMonths} month(s)</div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-indigo-600 shadow-sm">
          <CardContent className="pt-6 flex items-center gap-3">
            <div className="rounded-xl bg-indigo-50 p-2.5">
              <Layers className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-medium">Distinct Tests Analyzed</div>
              <div className="text-2xl font-bold text-gray-900">
                {isLoading ? "…" : tableItems.length}
              </div>
              <div className="text-[11px] text-muted-foreground">{categoryTitle.toLowerCase()}</div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-600 shadow-sm">
          <CardContent className="pt-6 flex items-center gap-3">
            <div className="rounded-xl bg-amber-50 p-2.5">
              <TrendingUp className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-medium">Top Requested Test</div>
              <div className="text-lg font-bold text-gray-900 truncate max-w-[210px]" title={topTest}>
                {isLoading ? "…" : topTest}
              </div>
              <div className="text-[11px] text-muted-foreground">Highest utilization</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Control Filters & Actions Bar */}
      <Card className="shadow-sm border-gray-200">
        <CardHeader className="pb-3 border-b border-gray-100">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-blue-600" />
                STATISTICAL DATA OF MONTHLY LABORATORY TESTS
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Generate and print monthly test quantity statistics formatted for official records and audit.
              </p>
            </div>

            {/* Print & Export Buttons */}
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="default"
                size="sm"
                onClick={() => handlePrint(false)}
                disabled={isLoading || exporting}
                className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Official Report</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePrint(true)}
                disabled={isLoading || exporting}
                className="flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 text-gray-600" />
                <span>PDF</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                disabled={isLoading}
                className="flex items-center gap-1.5"
              >
                <FileText className="w-4 h-4 text-emerald-600" />
                <span>CSV</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {/* Period Preset */}
            <div>
              <Label className="text-xs font-semibold text-gray-700">Time Period</Label>
              <Select value={preset} onValueChange={(v) => handlePresetChange(v as PresetRange)}>
                <SelectTrigger className="mt-1 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-[10000]">
                  <SelectItem value="prev3months">Previous 3 Months (Standard)</SelectItem>
                  <SelectItem value="thisMonth">Current Month</SelectItem>
                  <SelectItem value="lastMonth">Last Month</SelectItem>
                  <SelectItem value="prev6months">Previous 6 Months</SelectItem>
                  <SelectItem value="custom">Custom Date Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* From Date */}
            <div>
              <Label className="text-xs font-semibold text-gray-700">From Date</Label>
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => handleFromChange(e.target.value)}
                className="mt-1 bg-white"
              />
            </div>

            {/* To Date */}
            <div>
              <Label className="text-xs font-semibold text-gray-700">To Date</Label>
              <Input
                type="date"
                value={customTo}
                onChange={(e) => handleToChange(e.target.value)}
                className="mt-1 bg-white"
              />
            </div>

            {/* Category Filter */}
            <div>
              <Label className="text-xs font-semibold text-gray-700">Test Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as CategoryFilter)}>
                <SelectTrigger className="mt-1 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-[10000]">
                  <SelectItem value="hormone_special">Special Chemistry &amp; Hormone</SelectItem>
                  <SelectItem value="routine_hematology">Routine Hematology &amp; Urine</SelectItem>
                  <SelectItem value="serology_infectious">Serology &amp; Infectious</SelectItem>
                  <SelectItem value="all">All Laboratory Tests</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Search Input */}
            <div>
              <Label className="text-xs font-semibold text-gray-700">Search Test Name</Label>
              <div className="relative mt-1">
                <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-gray-400" />
                <Input
                  placeholder="e.g. TSH, HBA1C, BETA HCG, CBC..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 bg-white"
                />
              </div>
            </div>
          </div>

          {/* Active Period Banner */}
          <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 px-3">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>
                Report Title: <strong className="text-blue-900">STATISTICAL DATA OF MONTHLY LABORATORY TESTS</strong> &bull; {categoryTitle} &bull; {dateRangeStr}
              </span>
            </div>
            <div className="text-slate-500 hidden sm:block">
              {tableItems.length} test{tableItems.length === 1 ? "" : "s"} shown
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Table Preview (Formatted identically to Reference Document) */}
      <Card className="shadow-sm border-gray-200 overflow-hidden">
        <div className="bg-slate-100/75 p-3.5 border-b border-gray-200 flex items-center justify-between">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Official Utilization Format Preview
          </div>
          <Badge variant="outline" className="text-xs bg-white text-blue-700 border-blue-200">
            A4 Print Layout Ready
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50 border-b-2 border-slate-200">
              <TableRow>
                <TableHead className="w-16 text-center font-bold text-gray-800">S.NO</TableHead>
                <TableHead className="font-bold text-gray-800">TEST</TableHead>
                {monthLabels.map((lbl) => (
                  <TableHead key={lbl} className="text-center font-bold text-gray-700 hidden md:table-cell">
                    {lbl}
                  </TableHead>
                ))}
                <TableHead className="text-center font-bold text-gray-700 hidden sm:table-cell">
                  {numMonths}-Mo Total
                </TableHead>
                <TableHead className="text-center font-bold text-blue-900 bg-blue-50/60 w-48">
                  ESTIMATED MONTHLY USAGE
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={monthLabels.length + 4} className="text-center py-12 text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                      <span>Aggregating monthly laboratory data...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : tableItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={monthLabels.length + 4} className="text-center py-12 text-muted-foreground">
                    No tests recorded for the selected period and filters.
                  </TableCell>
                </TableRow>
              ) : (
                tableItems.map((item, idx) => (
                  <TableRow
                    key={item.testName}
                    className={idx % 2 === 1 ? "bg-slate-50/40 hover:bg-slate-100/50" : "hover:bg-slate-50"}
                  >
                    <TableCell className="text-center font-medium text-gray-600">{item.serial}</TableCell>
                    <TableCell className="font-semibold text-gray-900 tracking-wide font-mono text-sm">
                      {item.testName}
                    </TableCell>
                    {monthKeys.map((m) => (
                      <TableCell key={m} className="text-center text-gray-700 hidden md:table-cell">
                        {item.monthCounts[m] || 0}
                      </TableCell>
                    ))}
                    <TableCell className="text-center text-gray-700 hidden sm:table-cell font-medium">
                      {item.totalCount.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-center bg-blue-50/40 font-bold text-base text-blue-950">
                      <span className="inline-block px-3 py-1 rounded bg-blue-100/80 text-blue-900 font-mono">
                        {item.monthlyUsage}
                      </span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {tableItems.length > 0 && !isLoading && (
          <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-muted-foreground gap-2">
            <span>
              Showing {tableItems.length} test procedures &bull; {totalProcedures.toLocaleString()} total examinations
            </span>
            <div className="flex items-center gap-1.5 font-medium text-slate-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Verified against paid hospital laboratory invoices</span>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
