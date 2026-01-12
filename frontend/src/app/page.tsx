"use client";

import { useState, useEffect } from "react";
import PrioritySlider from "@/components/PrioritySlider";
import CarCard from "@/components/CarCard";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const NORMAL_CRITERIA = [
  { key: "price", label: "Preço" },
  { key: "age", label: "Novidade" },
  { key: "efficiency", label: "Eficiência" },
  { key: "hp", label: "Potência" },
];

const CORP_CRITERIA = [
  { key: "msrp", label: "Preço" },
  { key: "hwy", label: "Eficiência Auto" },
  { key: "city", label: "Eficiência Cidade" },
  { key: "age", label: "Novidade" },
  { key: "hp", label: "Potência" },
];

export default function Dashboard() {
  const [profile, setProfile] = useState("User Normal");
  const [priorities, setPriorities] = useState([5, 5, 5, 5]); // Matches NORMAL_CRITERIA length initially
  const [pricePref, setPricePref] = useState("Melhor negócio");
  const [filters, setFilters] = useState({
    make: "Todos",
    style: "Todos",
    size: "Todos",
    transmission: "Todos",
    doors: "Todos",
    electric: "Todos",
    luxury: "Todos",
    drive: "Todos"
  });
  const [results, setResults] = useState([]);
  const [options, setOptions] = useState({
    makes: [],
    styles: [],
    sizes: [],
    transmissions: [],
    doors: [],
    wheels: []
  });
  const [loading, setLoading] = useState(false);
  const [marketplaceInfo, setMarketplaceInfo] = useState({
    odometer: 50000,
    condition: "excellent",
    title_status: "clean",
    paint_color: "silver"
  });
  const [impacts, setImpacts] = useState<string[]>([]);

  useEffect(() => {
    if (profile === "User Normal") {
      setImpacts(["-", "-", "+", "-"]);
    } else {
      setImpacts(["-", "+", "+", "-", "-"]);
    }
  }, [profile]);

  useEffect(() => {
    fetch(`${API_BASE}/filter-options`)
      .then(res => res.json())
      .then(data => setOptions(data))
      .catch(err => console.error("Error fetching options:", err));
  }, []);

  const handleProfileChange = (p: string) => {
    setProfile(p);
    // Reset priorities to the correct length
    if (p === "User Normal") {
      setPriorities([5, 5, 5, 5]);
    } else {
      setPriorities([5, 5, 5, 5, 5]);
    }
  };

  const handleRecommend = async () => {
    setLoading(true);
    try {
      const resp = await fetch(`${API_BASE}/recommend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile,
          priorities,
          price_pref: pricePref,
          filters,
          marketplace_info: marketplaceInfo,
          custom_impacts: impacts
        })
      });
      const data = await resp.json();
      setResults(data.results || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const updatePriority = (idx: number, val: number) => {
    const newP = [...priorities];
    newP[idx] = val;
    setPriorities(newP);
  };

  const toggleImpact = (idx: number) => {
    const newImp = [...impacts];
    newImp[idx] = newImp[idx] === "+" ? "-" : "+";
    setImpacts(newImp);
  };

  const getDynamicLabel = (key: string, impact: string) => {
    switch (key) {
      case "price":
      case "msrp":
        return impact === "-" ? "Preço Baixo" : "Preço Premium";
      case "age":
        return impact === "-" ? "Mais Novos" : "Mais Antigos";
      case "efficiency":
      case "hwy":
      case "city":
        return impact === "+" ? "Mais Económicos" : "Performance Consumo";
      case "hp":
        return impact === "+" ? "Mais Potentes" : "Citadinos (Poupados)";
      default:
        return "Critério";
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 py-12">
      {/* Header */}
      <div className="text-center mb-16">
        <h1 className="text-5xl font-black mb-4 tracking-tight">
          NINEGEARS <span className="text-primary">AI</span>
        </h1>
        <p className="text-slate-400 text-lg max-w-2xl mx-auto">
          Inteligência Artificial para recomendação personalizada de veículos e previsão inteligente de preços.
        </p>
      </div>

      <div className="space-y-10">
        {/* Filters Top Section */}
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {/* Profile & Decision Priorities */}
            <div className="glass-panel p-6 space-y-6 flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-4">Configuração Geral</h2>
                <div className="flex bg-slate-800/50 p-1 rounded-xl mb-6">
                  <button
                    onClick={() => handleProfileChange("User Normal")}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${profile === "User Normal" ? "bg-primary text-white shadow-lg" : "text-slate-400 hover:text-white"}`}
                  >
                    Pessoal
                  </button>
                  <button
                    onClick={() => handleProfileChange("Empresa/Frota")}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${profile === "Empresa/Frota" ? "bg-primary text-white shadow-lg" : "text-slate-400 hover:text-white"}`}
                  >
                    Frota
                  </button>
                </div>

                {profile === "User Normal" && (
                  <div className="space-y-3">
                    <label className="text-xs text-slate-500 uppercase font-bold">Viés de Preço Inicial</label>
                    <div className="flex gap-4">
                      {["Melhor negócio", "Topo de gama"].map(pref => (
                        <label key={pref} className="flex items-center gap-2 cursor-pointer group">
                          <input
                            type="radio"
                            className="accent-primary"
                            checked={pricePref === pref}
                            onChange={() => setPricePref(pref)}
                          />
                          <span className="text-sm group-hover:text-primary transition-colors">{pref}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Priorities */}
            <div className="glass-panel p-6 lg:col-span-2">
              <h2 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-4">Prioridades e Direção</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                {(profile === "User Normal" ? NORMAL_CRITERIA : CORP_CRITERIA).map((c, idx) => (
                  <div key={c.key} className="relative group">
                    <PrioritySlider
                      label={getDynamicLabel(c.key, impacts[idx])}
                      value={priorities[idx]}
                      onChange={(v) => updatePriority(idx, v)}
                    />
                    <div className="flex items-center justify-between mt-[-8px] mb-2 px-1">
                      <span className="text-[10px] text-slate-500 uppercase font-black tracking-tighter">Objetivo:</span>
                      <button
                        onClick={() => toggleImpact(idx)}
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-all border ${impacts[idx] === "+"
                          ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/20"
                          : "bg-rose-500/10 text-rose-500 border-rose-500/20 hover:bg-rose-500/20"
                          }`}
                      >
                        {impacts[idx] === "+" ? "MAXIMIZAR" : "MINIMIZAR"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Technical Filters */}
            <div className="glass-panel p-6">
              <h2 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-4">Filtros Técnicos</h2>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-400">Marca</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
                    value={filters.make || 'Todos'}
                    onChange={(e) => setFilters({ ...filters, make: e.target.value })}
                  >
                    <option value="Todos">Todas</option>
                    {options.makes.map((m: string) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-400">Tamanho</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
                    value={filters.size || 'Todos'}
                    onChange={(e) => setFilters({ ...filters, size: e.target.value })}
                  >
                    <option value="Todos">Todos</option>
                    {options.sizes?.map((s: string) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-400">{profile === 'Empresa/Frota' ? 'Tração' : 'Transmissão'}</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
                    value={profile === 'Empresa/Frota' ? filters.drive : filters.transmission}
                    onChange={(e) => setFilters({ ...filters, [profile === 'Empresa/Frota' ? 'drive' : 'transmission']: e.target.value })}
                  >
                    <option value="Todos">Todos</option>
                    {(profile === 'Empresa/Frota' ? options.wheels : options.transmissions)?.map((o: string) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-400">Elétrico</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
                    value={filters.electric || 'Todos'}
                    onChange={(e) => setFilters({ ...filters, electric: e.target.value })}
                  >
                    <option value="Todos">Ambos</option>
                    <option value="Sim">Sim</option>
                    <option value="Não">Não</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Marketplace Information */}
            <div className="glass-panel p-6 lg:col-span-2">
              <h2 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-4">Informação de Mercado</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-400">Kilometragem</label>
                  <input
                    type="number"
                    className="input-field w-full text-sm py-1.5"
                    value={marketplaceInfo.odometer || ""}
                    onChange={(e) => setMarketplaceInfo({ ...marketplaceInfo, odometer: parseInt(e.target.value) })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-400">Estado</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
                    value={marketplaceInfo.condition || 'excellent'}
                    onChange={(e) => setMarketplaceInfo({ ...marketplaceInfo, condition: e.target.value })}
                  >
                    <option value="new">Novo</option>
                    <option value="excellent">Excelente</option>
                    <option value="good">Bom</option>
                    <option value="salvage">Salvado</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-400">Título</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
                    value={marketplaceInfo.title_status || 'clean'}
                    onChange={(e) => setMarketplaceInfo({ ...marketplaceInfo, title_status: e.target.value })}
                  >
                    <option value="clean">Clean</option>
                    <option value="rebuilt">Rebuilt</option>
                    <option value="salvage">Salvage</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-400">Cor</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
                    value={marketplaceInfo.paint_color || 'silver'}
                    onChange={(e) => setMarketplaceInfo({ ...marketplaceInfo, paint_color: e.target.value })}
                  >
                    {['white', 'blue', 'red', 'black', 'silver', 'grey', 'brown', 'yellow', 'green'].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* CTA Button as the last item in the grid, spanning needed columns or in own card */}
            <div className="flex items-center justify-center lg:col-span-2 xl:col-span-2">
              <button
                onClick={handleRecommend}
                disabled={loading}
                className="w-full py-5 glow-button rounded-2xl font-bold text-xl disabled:opacity-50"
              >
                {loading ? "Processando..." : "Analisar Melhores Opções"}
              </button>
            </div>
          </div>
        </div>

        {/* Results Area - Bottom Full Width */}
        <div>
          {results.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {results.map((car, i) => (
                <CarCard key={i} car={car} />
              ))}
            </div>
          ) : (
            <div className="glass-panel py-20 flex flex-col items-center justify-center text-center border-dashed border-2 border-white/5 rounded-3xl">
              <div className="w-20 h-20 bg-slate-800/50 rounded-full flex items-center justify-center mb-6">
                <svg className="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <h3 className="text-2xl font-bold text-slate-400 mb-2">Pronto para começar?</h3>
              <p className="text-slate-500 max-w-sm mx-auto">Configure os campos acima para que a nossa IA encontre as melhores ofertas de mercado para si.</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
