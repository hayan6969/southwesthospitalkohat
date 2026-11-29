
import { useAuth } from "@/hooks/useAuth";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MySupplyRequests } from "@/components/inventory/MySupplyRequests";
import { PathologyReportWizard } from "@/components/lab/PathologyReportWizard";
import { PathologyReportHistory } from "@/components/lab/PathologyReportHistory";
import { PathologyTestTypeManager } from "@/components/lab/PathologyTestTypeManager";
import { LabStockManager } from "@/components/lab/LabStockManager";
import { LabReportsTracking } from "@/components/lab/LabReportsTracking";
import { TestUtilizationReport } from "@/components/lab/TestUtilizationReport";
import { ShoppingCart, Microscope, History, Settings2, BedDouble, Boxes, BarChart3, ClipboardList, FileSpreadsheet } from "lucide-react";
import AppLayout from "@/layouts/AppLayout";
import { IPDLabQueue } from "@/components/ipd/IPDLabQueue";
import { PendingLabTests } from "@/components/lab/PendingLabTests";

export default function DashboardLab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "pathology";
  const { profile } = useAuth();

  const handleTabChange = (value: string) => {
    setSearchParams({ tab: value });
  };

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <AppLayout sidebarRole="lab">
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList className="h-auto min-h-10 flex flex-wrap gap-1.5 justify-start w-full p-1.5 bg-slate-100/90 border border-slate-200">
          <TabsTrigger value="pathology" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <Microscope className="w-3.5 h-3.5" />
            <span>New Lab Report</span>
          </TabsTrigger>
          <TabsTrigger value="pathology-history" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <History className="w-3.5 h-3.5" />
            <span>Report History</span>
          </TabsTrigger>
          <TabsTrigger value="pending" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Pending Tests</span>
          </TabsTrigger>
          <TabsTrigger value="reports" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Reports &amp; Tracking</span>
          </TabsTrigger>
          <TabsTrigger value="utilization" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Test Utilization</span>
          </TabsTrigger>
          <TabsTrigger value="manage-tests" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <Settings2 className="w-3.5 h-3.5" />
            <span>Manage Tests</span>
          </TabsTrigger>
          <TabsTrigger value="stock" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <Boxes className="w-3.5 h-3.5" />
            <span>Lab Stock</span>
          </TabsTrigger>
          <TabsTrigger value="ipd" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <BedDouble className="w-3.5 h-3.5" />
            <span>IPD Orders</span>
          </TabsTrigger>
          <TabsTrigger value="supplies" className="flex items-center gap-1.5 text-xs sm:text-sm">
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Request Supplies</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ipd">
          <IPDLabQueue />
        </TabsContent>

        <TabsContent value="pathology">
          <PathologyReportWizard />
        </TabsContent>

        <TabsContent value="pathology-history">
          <PathologyReportHistory />
        </TabsContent>

        <TabsContent value="pending">
          <PendingLabTests />
        </TabsContent>

        <TabsContent value="reports">
          <LabReportsTracking />
        </TabsContent>

        <TabsContent value="utilization">
          <TestUtilizationReport />
        </TabsContent>

        <TabsContent value="manage-tests">
          <PathologyTestTypeManager priceEditable={false} />
        </TabsContent>

        <TabsContent value="stock">
          <LabStockManager />
        </TabsContent>

        <TabsContent value="supplies">
          <MySupplyRequests />
        </TabsContent>
      </Tabs>
    </AppLayout>
  );
}
