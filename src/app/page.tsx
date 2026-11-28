"use client";

import { useState } from "react";
import { HexAnalysisMap } from "@/components/map";
import { SiteInspectorPanel } from "@/components/panel/site-inspector-panel";
import rawAnalysis from "@/data/analysis.agrifood.json";
import type { Analysis } from "@/types";

const analysisData = rawAnalysis as unknown as Analysis;

export default function Home() {
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);

  return (
    <main className="flex h-screen w-screen flex-col gap-4 overflow-hidden bg-slate-100 p-4 lg:flex-row">
      <div className="h-[55vh] flex-1 lg:h-full">
        <HexAnalysisMap
          analysis={analysisData}
          selectedSiteId={selectedSiteId}
          onSelectSite={setSelectedSiteId}
        />
      </div>

      <div className="h-[45vh] w-full shrink-0 lg:h-full lg:w-[420px]">
        <SiteInspectorPanel
          analysis={analysisData}
          selectedSiteId={selectedSiteId}
          onSelectSite={setSelectedSiteId}
        />
      </div>
    </main>
  );
}