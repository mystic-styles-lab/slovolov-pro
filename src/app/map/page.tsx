'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import MainLayout from '@/components/MainLayout';
import { useStore } from '@/store/store';

interface SubclusterConfig {
  subclusterId: string;
  models: string[];
  filters: string[];
}

export default function MapPage() {
  const router = useRouter();
  const { clusters, filters, searchModels, loadData } = useStore();
  const [configs, setConfigs] = useState<SubclusterConfig[]>([]);
  const [expandedClusters, setExpandedClusters] = useState<Record<string, boolean>>({});
  const [expandedSubclusters, setExpandedSubclusters] = useState<Record<string, boolean>>({});
  const [zoom, setZoom] = useState(0.7);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [panelOpen, setPanelOpen] = useState(false);
  const [selectedSubcluster, setSelectedSubcluster] = useState<{ clusterId: string; subclusterId: string } | null>(null);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [queriesExpanded, setQueriesExpanded] = useState(true);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    // Принудительно загружаем свежие данные при каждом открытии карты
    loadData();
    
    // Загружаем конфигурации из localStorage
    const saved = localStorage.getItem('subclusterConfigs');
    if (saved) {
      try {
        setConfigs(JSON.parse(saved));
      } catch (e) {
        console.error('Error loading configs:', e);
      }
    }
    
    // Перезагружаем данные при фокусе окна
    const handleFocus = () => {
      loadData();
      // Перезагружаем конфигурации
      const savedConfigs = localStorage.getItem('subclusterConfigs');
      if (savedConfigs) {
        try {
          setConfigs(JSON.parse(savedConfigs));
        } catch (e) {
          console.error('Error reloading configs:', e);
        }
      }
    };
    
    // Слушаем изменения в localStorage
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'subclusterConfigs' && e.newValue) {
        try {
          setConfigs(JSON.parse(e.newValue));
        } catch (err) {
          console.error('Error parsing storage update:', err);
        }
      }
    };
    
    window.addEventListener('focus', handleFocus);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('storage', handleStorage);
    };
  }, [loadData]);

  // По умолчанию всё раскрыто
  useEffect(() => {
    if (clusters.length > 0) {
      const expClusters: Record<string, boolean> = {};
      const expSubs: Record<string, boolean> = {};
      clusters.forEach(c => {
        expClusters[c.id] = true;
        c.types.forEach(t => {
          const cfg = configs.find(x => x.subclusterId === t.id);
          if (cfg && (cfg.models.length > 0 || cfg.filters.length > 0)) {
            expSubs[t.id] = true;
          }
        });
      });
      setExpandedClusters(expClusters);
      setExpandedSubclusters(expSubs);
    }
  }, [clusters, configs]);

  const getConfig = useCallback((subclusterId: string): SubclusterConfig => {
    const existing = configs.find(c => c.subclusterId === subclusterId);
    return existing || { subclusterId, models: [], filters: [] };
  }, [configs]);

  const saveConfig = (config: SubclusterConfig) => {
    const newConfigs = configs.filter(c => c.subclusterId !== config.subclusterId);
    if (config.models.length > 0 || config.filters.length > 0) {
      newConfigs.push(config);
    }
    setConfigs(newConfigs);
    localStorage.setItem('subclusterConfigs', JSON.stringify(newConfigs));
    
    // Синхронизируем с clusterConfigs для страницы кластеров
    const savedClusterConfigs = localStorage.getItem('clusterConfigs');
    if (savedClusterConfigs) {
      try {
        const clusterConfigs = JSON.parse(savedClusterConfigs);
        // Находим кластер для этого подкластера
        let clusterId = '';
        for (const cluster of clusters) {
          if (cluster.types.find(t => t.id === config.subclusterId)) {
            clusterId = cluster.id;
            break;
          }
        }
        if (clusterId) {
          const newClusterConfigs = clusterConfigs.filter(
            (c: { typeId?: string }) => c.typeId !== config.subclusterId
          );
          if (config.models.length > 0 || config.filters.length > 0) {
            newClusterConfigs.push({
              clusterId,
              typeId: config.subclusterId,
              models: config.models,
              filters: config.filters,
            });
          }
          localStorage.setItem('clusterConfigs', JSON.stringify(newClusterConfigs));
        }
      } catch (e) {
        console.error('Error syncing clusterConfigs:', e);
      }
    }
  };

  const toggleModel = (modelId: string) => {
    if (!selectedSubcluster) return;
    const config = getConfig(selectedSubcluster.subclusterId);
    const models = config.models.includes(modelId)
      ? config.models.filter(m => m !== modelId)
      : [...config.models, modelId];
    saveConfig({ ...config, models });
  };

  const toggleFilter = (filterId: string) => {
    if (!selectedSubcluster) return;
    const config = getConfig(selectedSubcluster.subclusterId);
    const filtersList = config.filters.includes(filterId)
      ? config.filters.filter(f => f !== filterId)
      : [...config.filters, filterId];
    saveConfig({ ...config, filters: filtersList });
  };

  const toggleCluster = (id: string) => {
    setExpandedClusters(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSubcluster = (id: string) => {
    setExpandedSubclusters(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAll = () => {
    const newClusters: Record<string, boolean> = {};
    const newSubs: Record<string, boolean> = {};
    clusters.forEach(c => {
      newClusters[c.id] = true;
      c.types.forEach(t => {
        const cfg = getConfig(t.id);
        if (cfg.models.length > 0 || cfg.filters.length > 0) {
          newSubs[t.id] = true;
        }
      });
    });
    setExpandedClusters(newClusters);
    setExpandedSubclusters(newSubs);
  };

  const collapseAll = () => {
    setExpandedClusters({});
    setExpandedSubclusters({});
  };

  const goToResult = (clusterId: string, subclusterId: string) => {
    router.push(`/result?cluster=${encodeURIComponent(clusterId)}&subcluster=${encodeURIComponent(subclusterId)}`);
  };

  const goToSubcluster = (clusterId: string, subclusterId: string) => {
    router.push(`/clusters?cluster=${encodeURIComponent(clusterId)}&subcluster=${encodeURIComponent(subclusterId)}`);
  };

  const goToModel = (modelId: string) => {
    router.push(`/models?id=${encodeURIComponent(modelId)}`);
  };

  const goToFilter = (filterId: string) => {
    router.push(`/filters?id=${encodeURIComponent(filterId)}`);
  };

  const clusterColors = ['#6366f1', '#10b981', '#ef4444', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899'];

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.node-interactive')) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleWheel = (e: React.WheelEvent) => {
    const delta = e.deltaY > 0 ? 0.92 : 1.08;
    setZoom(prev => Math.min(Math.max(prev * delta, 0.15), 2.5));
  };

  // Функция для измерения ширины текста
  const measureText = (text: string, fontSize: number): number => {
    return text.length * fontSize * 0.6 + 16;
  };

  // Поиск
  const matchesSearch = (text: string): boolean => {
    if (!searchQuery.trim()) return false;
    return text.toLowerCase().includes(searchQuery.toLowerCase());
  };

  // Поиск подкластера по модели или фильтру
  const findSubclusterByModelOrFilter = useCallback((query: string) => {
    if (!query.trim()) return null;
    const lower = query.toLowerCase();
    
    // Ищем модель по имени
    const matchedModel = searchModels.find(m => m.name.toLowerCase().includes(lower));
    if (matchedModel) {
      // Ищем подкластер с этой моделью
      for (const config of configs) {
        if (config.models.includes(matchedModel.id)) {
          // Находим кластер и подкластер
          for (const cluster of clusters) {
            const sub = cluster.types.find(t => t.id === config.subclusterId);
            if (sub) {
              return { clusterId: cluster.id, subclusterId: sub.id };
            }
          }
        }
      }
    }
    
    // Ищем фильтр по имени
    const matchedFilter = filters.find(f => f.name.toLowerCase().includes(lower));
    if (matchedFilter) {
      // Ищем подкластер с этим фильтром
      for (const config of configs) {
        if (config.filters.includes(matchedFilter.id)) {
          // Находим кластер и подкластер
          for (const cluster of clusters) {
            const sub = cluster.types.find(t => t.id === config.subclusterId);
            if (sub) {
              return { clusterId: cluster.id, subclusterId: sub.id };
            }
          }
        }
      }
    }
    
    return null;
  }, [searchModels, filters, configs, clusters]);

  // При поиске автоматически выбираем подкластер и раскрываем его
  useEffect(() => {
    if (searchQuery.trim()) {
      const found = findSubclusterByModelOrFilter(searchQuery);
      if (found) {
        setSelectedSubcluster(found);
        setExpandedClusters(prev => ({ ...prev, [found.clusterId]: true }));
        setExpandedSubclusters(prev => ({ ...prev, [found.subclusterId]: true }));
        setPanelOpen(true);
      }
    }
  }, [searchQuery, findSubclusterByModelOrFilter]);

  // Размеры
  const nodeH = 32;
  const gapX = 60;
  const gapY = 16;
  const padding = 10;
  const viewBtnSize = 26;

  const selectedConfig = selectedSubcluster ? getConfig(selectedSubcluster.subclusterId) : null;

  // Расчёт раскладки
  const calculateLayout = () => {
    const layout: {
      clusters: { id: string; x: number; y: number; w: number; h: number; name: string; color: string; expanded: boolean; highlight: boolean }[];
      subclusters: { id: string; clusterId: string; x: number; y: number; w: number; h: number; name: string; color: string; expanded: boolean; highlight: boolean }[];
      modelBoxes: { subclusterId: string; x: number; y: number; w: number; h: number; items: { id: string; name: string; y: number; w: number; highlight: boolean }[] }[];
      filterBoxes: { subclusterId: string; x: number; y: number; w: number; h: number; items: { id: string; name: string; y: number; w: number; highlight: boolean }[] }[];
      viewButtons: { subclusterId: string; clusterId: string; x: number; y: number }[];
      lines: { x1: number; y1: number; x2: number; y2: number; color: string }[];
      totalWidth: number;
      totalHeight: number;
    } = { clusters: [], subclusters: [], modelBoxes: [], filterBoxes: [], viewButtons: [], lines: [], totalWidth: 800, totalHeight: 600 };

    let currentY = 50;
    const colCluster = 50;

    // Находим максимальную ширину кластера
    let maxClusterW = 120;
    clusters.forEach(cluster => {
      const name = cluster.name.replace(/^Кластер \d+ - /, '');
      const w = measureText(name, 11) + 20;
      maxClusterW = Math.max(maxClusterW, w);
    });

    // Находим максимальную ширину подкластера
    // Добавляем место для: +/- кнопка (24px), текст, стрелка (20px), 2 счетчика (по 14px)
    let maxSubW = 100;
    clusters.forEach(cluster => {
      cluster.types.forEach(type => {
        const cfg = getConfig(type.id);
        const hasItems = cfg.models.length > 0 || cfg.filters.length > 0;
        const textW = measureText(type.name, 10);
        // Базовая ширина: отступ + текст + стрелка + счетчики
        const w = (hasItems ? 28 : 12) + textW + 24 + (cfg.models.length > 0 ? 16 : 0) + (cfg.filters.length > 0 ? 16 : 0) + 12;
        maxSubW = Math.max(maxSubW, w);
      });
    });

    const colSub = colCluster + maxClusterW + gapX;

    // Находим максимальную ширину моделей и фильтров
    let maxModelW = 80;
    let maxFilterW = 80;
    searchModels.forEach(m => {
      const w = measureText(m.name, 9) + padding * 2;
      maxModelW = Math.max(maxModelW, w);
    });
    filters.forEach(f => {
      const w = measureText(f.name, 9) + padding * 2;
      maxFilterW = Math.max(maxFilterW, w);
    });

    const colModels = colSub + maxSubW + gapX;
    const colFilters = colModels + maxModelW + padding * 2 + gapX;
    const colView = colFilters + maxFilterW + padding * 2 + gapX;

    clusters.forEach((cluster, clusterIdx) => {
      const color = clusterColors[clusterIdx % clusterColors.length];
      const isExpanded = expandedClusters[cluster.id];
      const clusterStartY = currentY;
      const clusterName = cluster.name.replace(/^Кластер \d+ - /, '');
      const clusterW = measureText(clusterName, 11) + 20;

      if (isExpanded && cluster.types.length > 0) {
        cluster.types.forEach((type) => {
          const subY = currentY;
          const subExpanded = expandedSubclusters[type.id];
          const config = getConfig(type.id);
          const hasModels = config.models.length > 0;
          const hasFilters = config.filters.length > 0;
          const hasItems = hasModels || hasFilters;
          const textW = measureText(type.name, 10);
          // Ширина: отступ слева + текст + стрелка + счетчики + отступ справа
          const subW = (hasItems ? 28 : 12) + textW + 24 + (hasModels ? 16 : 0) + (hasFilters ? 16 : 0) + 12;

          layout.subclusters.push({
            id: type.id,
            clusterId: cluster.id,
            x: colSub,
            y: subY,
            w: subW,
            h: nodeH,
            name: type.name,
            color,
            expanded: subExpanded,
            highlight: matchesSearch(type.name)
          });

          let maxItemHeight = nodeH;
          let lastBoxEndX = colSub + subW;

          if (subExpanded && (hasModels || hasFilters)) {
            // Модели
            if (hasModels) {
              const modelItems = config.models.map((mid, i) => {
                const m = searchModels.find(x => x.id === mid);
                const name = m?.name || mid;
                const w = measureText(name, 9);
                return { id: mid, name, y: padding + i * (nodeH - 4), w, highlight: matchesSearch(name) };
              });
              const boxW = maxModelW + padding * 2;
              const boxH = modelItems.length * (nodeH - 4) + padding * 2;
              layout.modelBoxes.push({
                subclusterId: type.id,
                x: colModels,
                y: subY,
                w: boxW,
                h: boxH,
                items: modelItems
              });
              layout.lines.push({
                x1: colSub + subW,
                y1: subY + nodeH / 2,
                x2: colModels,
                y2: subY + boxH / 2,
                color: '#22c55e'
              });
              maxItemHeight = Math.max(maxItemHeight, boxH);
              lastBoxEndX = colModels + boxW;
            }

            // Фильтры
            if (hasFilters) {
              const filterItems = config.filters.map((fid, i) => {
                const f = filters.find(x => x.id === fid);
                const name = f?.name || fid;
                const w = measureText(name, 9);
                return { id: fid, name, y: padding + i * (nodeH - 4), w, highlight: matchesSearch(name) };
              });
              const boxW = maxFilterW + padding * 2;
              const boxH = filterItems.length * (nodeH - 4) + padding * 2;
              const filterBoxX = hasModels ? colFilters : colModels;
              layout.filterBoxes.push({
                subclusterId: type.id,
                x: filterBoxX,
                y: subY,
                w: boxW,
                h: boxH,
                items: filterItems
              });
              const fromX = hasModels ? colModels + maxModelW + padding * 2 : colSub + subW;
              const fromY = hasModels ? subY + (layout.modelBoxes[layout.modelBoxes.length - 1]?.h || nodeH) / 2 : subY + nodeH / 2;
              layout.lines.push({
                x1: fromX,
                y1: fromY,
                x2: filterBoxX,
                y2: subY + boxH / 2,
                color: '#f97316'
              });
              maxItemHeight = Math.max(maxItemHeight, boxH);
              lastBoxEndX = filterBoxX + boxW;
            }

            // Кнопка просмотра (маленькая с глазом)
            const viewX = hasFilters ? (hasModels ? colView : colFilters) : (hasModels ? colFilters : colModels);
            layout.viewButtons.push({
              subclusterId: type.id,
              clusterId: cluster.id,
              x: viewX,
              y: subY + maxItemHeight / 2 - viewBtnSize / 2
            });
            layout.lines.push({
              x1: lastBoxEndX,
              y1: subY + maxItemHeight / 2,
              x2: viewX,
              y2: subY + maxItemHeight / 2,
              color: 'rgba(255,255,255,0.15)'
            });
          }

          currentY += maxItemHeight + gapY;
        });
      } else {
        currentY += nodeH + gapY;
      }

      const clusterEndY = currentY - gapY;
      const clusterCenterY = clusterStartY + (clusterEndY - clusterStartY) / 2 - nodeH / 2;
      const clusterY = isExpanded && cluster.types.length > 0 ? clusterCenterY : clusterStartY;

      layout.clusters.push({
        id: cluster.id,
        x: colCluster,
        y: clusterY,
        w: clusterW,
        h: nodeH,
        name: clusterName,
        color,
        expanded: isExpanded,
        highlight: matchesSearch(clusterName)
      });

      // Линии от кластера ко всем подкластерам
      if (isExpanded) {
        layout.subclusters
          .filter(s => s.clusterId === cluster.id)
          .forEach(s => {
            layout.lines.push({
              x1: colCluster + clusterW,
              y1: clusterY + nodeH / 2,
              x2: colSub,
              y2: s.y + nodeH / 2,
              color
            });
          });
      }

      currentY += 25;
    });

    layout.totalHeight = currentY + 100;
    layout.totalWidth = colView + viewBtnSize + 100;
    return layout;
  };

  const layout = calculateLayout();

  return (
    <MainLayout>
      <div className="h-full flex overflow-hidden bg-[#0a0a0a]">
        {/* Canvas */}
        <div 
          className="flex-1 overflow-hidden relative"
          style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
        >
          <div 
            className="absolute inset-0"
            style={{
              backgroundImage: `radial-gradient(circle, rgba(255,255,255,0.02) 1px, transparent 1px)`,
              backgroundSize: `${16 * zoom}px ${16 * zoom}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px`,
            }}
          />

          {/* Панель управления */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
            {/* Поиск */}
            <div className="relative">
              <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск..."
                className="w-44 h-7 pl-8 pr-2 bg-black/80 border border-white/10 rounded text-xs text-white placeholder-white/30 focus:outline-none focus:border-white/20"
              />
            </div>

            {/* Зум и управление */}
            <div className="flex items-center gap-1 bg-black/80 rounded p-1 border border-white/5">
              <button 
                onClick={() => {
                  loadData();
                  const saved = localStorage.getItem('subclusterConfigs');
                  if (saved) {
                    try { setConfigs(JSON.parse(saved)); } catch {}
                  }
                }} 
                className="px-2 h-6 text-[10px] text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 rounded flex items-center gap-1"
                title="Обновить данные"
              >
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
                </svg>
                Обновить
              </button>
              <button 
                onClick={() => {
                  if (confirm('Сбросить все конфигурации подкластеров? Это удалит привязки моделей и фильтров.')) {
                    localStorage.removeItem('subclusterConfigs');
                    localStorage.removeItem('clusterConfigs');
                    setConfigs([]);
                    loadData();
                  }
                }} 
                className="px-2 h-6 text-[10px] text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded"
                title="Сбросить все конфигурации"
              >
                Сброс
              </button>
              <div className="w-px h-4 bg-white/10" />
              <button onClick={() => setZoom(z => Math.min(z * 1.2, 2.5))} className="w-6 h-6 flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 rounded">
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>
              </button>
              <span className="px-1 text-[10px] text-white/40 min-w-[32px] text-center">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom(z => Math.max(z * 0.8, 0.15))} className="w-6 h-6 flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 rounded">
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14"/></svg>
              </button>
              <div className="w-px h-4 bg-white/10" />
              <button onClick={() => { setZoom(0.7); setPan({ x: 0, y: 0 }); }} className="px-2 h-6 text-[10px] text-white/50 hover:text-white hover:bg-white/10 rounded">
                Reset
              </button>
              <div className="w-px h-4 bg-white/10" />
              <button onClick={expandAll} className="px-2 h-6 text-[10px] text-white/50 hover:text-white hover:bg-white/10 rounded">
                Раскрыть
              </button>
              <button onClick={collapseAll} className="px-2 h-6 text-[10px] text-white/50 hover:text-white hover:bg-white/10 rounded">
                Свернуть
              </button>
            </div>

            {/* Бургер для панели редактирования */}
            <button
              onClick={() => setPanelOpen(!panelOpen)}
              className={`w-7 h-7 flex items-center justify-center rounded border transition-colors ${
                panelOpen ? 'bg-white/10 border-white/20 text-white' : 'bg-black/80 border-white/5 text-white/50 hover:text-white'
              }`}
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
              </svg>
            </button>
          </div>

          <svg 
            ref={svgRef}
            className="absolute inset-0"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
              width: layout.totalWidth,
              height: layout.totalHeight,
            }}
          >
            {/* Lines */}
            {layout.lines.map((line, idx) => (
              <line
                key={idx}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                stroke={line.color}
                strokeWidth="1.5"
                strokeOpacity="0.35"
              />
            ))}

            {/* Clusters */}
            {layout.clusters.map(c => (
              <g key={c.id} className="node-interactive cursor-pointer" onClick={() => toggleCluster(c.id)}>
                <rect 
                  x={c.x} y={c.y} width={c.w} height={c.h} rx="4" 
                  fill={c.highlight ? `${c.color}50` : `${c.color}20`} 
                  stroke={c.highlight ? '#fff' : c.color} 
                  strokeWidth={c.highlight ? 2 : 1.5} 
                />
                <g transform={`translate(${c.x + 12}, ${c.y + c.h / 2}) rotate(${c.expanded ? 90 : 0})`}>
                  <polygon points="-4,-5 5,0 -4,5" fill="white" opacity="0.7" />
                </g>
                <text x={c.x + 26} y={c.y + c.h / 2 + 4} fill="white" fontSize="11" fontWeight="500">
                  {c.name}
                </text>
              </g>
            ))}

            {/* Subclusters */}
            {layout.subclusters.map(s => {
              const config = getConfig(s.id);
              const hasItems = config.models.length > 0 || config.filters.length > 0;
              const hasModels = config.models.length > 0;
              const hasFilters = config.filters.length > 0;
              const isSelected = selectedSubcluster?.subclusterId === s.id;
              
              // Рассчитываем позиции элементов справа налево
              let rightOffset = 8; // Начальный отступ справа
              const filterBadgeX = hasFilters ? s.x + s.w - rightOffset - 6 : 0;
              if (hasFilters) rightOffset += 16;
              const modelBadgeX = hasModels ? s.x + s.w - rightOffset - 6 : 0;
              if (hasModels) rightOffset += 16;
              const arrowX = s.x + s.w - rightOffset - 8;

              return (
                <g key={s.id} className="node-interactive cursor-pointer">
                  <rect
                    x={s.x} y={s.y} width={s.w} height={s.h} rx="4"
                    fill={s.highlight ? 'rgba(255,255,255,0.15)' : isSelected ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.05)'}
                    stroke={s.highlight ? '#fff' : isSelected ? '#fff' : 'rgba(255,255,255,0.15)'}
                    strokeWidth={s.highlight || isSelected ? 2 : 1}
                    onClick={() => setSelectedSubcluster({ clusterId: s.clusterId, subclusterId: s.id })}
                    onDoubleClick={() => goToSubcluster(s.clusterId, s.id)}
                  />
                  {hasItems && (
                    <g onClick={(e) => { e.stopPropagation(); toggleSubcluster(s.id); }} style={{ cursor: 'pointer' }}>
                      <circle cx={s.x + 12} cy={s.y + s.h / 2} r="7" fill="rgba(255,255,255,0.1)" />
                      {s.expanded ? (
                        <line x1={s.x + 8} y1={s.y + s.h / 2} x2={s.x + 16} y2={s.y + s.h / 2} stroke="white" strokeWidth="2" />
                      ) : (
                        <g>
                          <line x1={s.x + 8} y1={s.y + s.h / 2} x2={s.x + 16} y2={s.y + s.h / 2} stroke="white" strokeWidth="2" />
                          <line x1={s.x + 12} y1={s.y + s.h / 2 - 4} x2={s.x + 12} y2={s.y + s.h / 2 + 4} stroke="white" strokeWidth="2" />
                        </g>
                      )}
                    </g>
                  )}
                  <text
                    x={s.x + (hasItems ? 24 : 8)}
                    y={s.y + s.h / 2 + 4}
                    fill="white"
                    fontSize="10"
                    opacity="0.8"
                    onClick={() => setSelectedSubcluster({ clusterId: s.clusterId, subclusterId: s.id })}
                    onDoubleClick={() => goToSubcluster(s.clusterId, s.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    {s.name}
                  </text>
                  {/* Иконка ссылки (стрелка вверх) */}
                  <g 
                    className="node-interactive" 
                    onClick={() => goToSubcluster(s.clusterId, s.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <circle cx={arrowX} cy={s.y + s.h / 2} r="8" fill="rgba(255,255,255,0.08)" />
                    <path 
                      d={`M${arrowX - 4} ${s.y + s.h / 2 + 1} l4 -4 l4 4`}
                      stroke="rgba(255,255,255,0.5)" 
                      strokeWidth="1.5" 
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </g>
                  {hasModels && (
                    <g>
                      <circle cx={modelBadgeX} cy={s.y + s.h / 2} r="6" fill="#22c55e" opacity="0.9" />
                      <text x={modelBadgeX} y={s.y + s.h / 2 + 3} fill="white" fontSize="8" textAnchor="middle" fontWeight="500">{config.models.length}</text>
                    </g>
                  )}
                  {hasFilters && (
                    <g>
                      <circle cx={filterBadgeX} cy={s.y + s.h / 2} r="6" fill="#f97316" opacity="0.9" />
                      <text x={filterBadgeX} y={s.y + s.h / 2 + 3} fill="white" fontSize="8" textAnchor="middle" fontWeight="500">{config.filters.length}</text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Model boxes */}
            {layout.modelBoxes.map((box, idx) => (
              <g key={`mbox-${idx}`}>
                <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="4" fill="rgba(34,197,94,0.08)" stroke="#22c55e" strokeWidth="1" strokeOpacity="0.5" />
                <text x={box.x + 6} y={box.y - 5} fill="#22c55e" fontSize="8" opacity="0.7">Модели</text>
                {box.items.map((item) => (
                  <g key={item.id} className="node-interactive cursor-pointer" onClick={() => goToModel(item.id)}>
                    <rect 
                      x={box.x + padding} y={box.y + item.y} width={box.w - padding * 2} height={nodeH - 6} rx="3" 
                      fill={item.highlight ? 'rgba(34,197,94,0.35)' : 'rgba(34,197,94,0.15)'} 
                      stroke={item.highlight ? '#22c55e' : 'none'}
                      strokeWidth={item.highlight ? 1 : 0}
                    />
                    <text x={box.x + padding + 6} y={box.y + item.y + (nodeH - 6) / 2 + 3} fill="#22c55e" fontSize="9">
                      {item.name}
                    </text>
                    {/* Иконка ссылки */}
                    <g transform={`translate(${box.x + box.w - padding - 10}, ${box.y + item.y + (nodeH - 6) / 2})`}>
                      <path d="M-4 1 l4 -4 l4 4" stroke="#22c55e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.6" />
                    </g>
                  </g>
                ))}
              </g>
            ))}

            {/* Filter boxes */}
            {layout.filterBoxes.map((box, idx) => (
              <g key={`fbox-${idx}`}>
                <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="4" fill="rgba(249,115,22,0.08)" stroke="#f97316" strokeWidth="1" strokeOpacity="0.5" />
                <text x={box.x + 6} y={box.y - 5} fill="#f97316" fontSize="8" opacity="0.7">Фильтры</text>
                {box.items.map((item) => (
                  <g key={item.id} className="node-interactive cursor-pointer" onClick={() => goToFilter(item.id)}>
                    <rect 
                      x={box.x + padding} y={box.y + item.y} width={box.w - padding * 2} height={nodeH - 6} rx="3" 
                      fill={item.highlight ? 'rgba(249,115,22,0.35)' : 'rgba(249,115,22,0.15)'} 
                      stroke={item.highlight ? '#f97316' : 'none'}
                      strokeWidth={item.highlight ? 1 : 0}
                    />
                    <text x={box.x + padding + 6} y={box.y + item.y + (nodeH - 6) / 2 + 3} fill="#f97316" fontSize="9">
                      {item.name}
                    </text>
                    {/* Иконка ссылки */}
                    <g transform={`translate(${box.x + box.w - padding - 10}, ${box.y + item.y + (nodeH - 6) / 2})`}>
                      <path d="M-4 1 l4 -4 l4 4" stroke="#f97316" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.6" />
                    </g>
                  </g>
                ))}
              </g>
            ))}

            {/* View buttons (маленькие кнопки с глазом) */}
            {layout.viewButtons.map((btn, idx) => (
              <g 
                key={`view-${idx}`} 
                className="node-interactive cursor-pointer"
                onClick={() => goToResult(btn.clusterId, btn.subclusterId)}
              >
                <circle 
                  cx={btn.x + viewBtnSize / 2} 
                  cy={btn.y + viewBtnSize / 2} 
                  r={viewBtnSize / 2} 
                  fill="rgba(255,255,255,0.05)" 
                  stroke="rgba(255,255,255,0.2)" 
                  strokeWidth="1"
                />
                {/* Глаз */}
                <g transform={`translate(${btn.x + viewBtnSize / 2}, ${btn.y + viewBtnSize / 2})`}>
                  <ellipse cx="0" cy="0" rx="5" ry="3.5" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
                  <circle cx="0" cy="0" r="2" fill="rgba(255,255,255,0.4)" />
                </g>
              </g>
            ))}
          </svg>
        </div>

        {/* Боковая панель редактирования (открывается по бургеру) */}
        {panelOpen && (
          <div className="w-72 bg-[#111] border-l border-white/5 flex flex-col overflow-hidden">
            {selectedSubcluster ? (
              <>
                <div className="p-3 border-b border-white/5">
                  <div className="text-[9px] text-white/30 mb-0.5">Подкластер</div>
                  <h2 className="text-sm font-medium text-white truncate">
                    {clusters.find(c => c.id === selectedSubcluster.clusterId)?.types.find(t => t.id === selectedSubcluster.subclusterId)?.name}
                  </h2>
                  <div className="text-[9px] text-white/20 mt-0.5 truncate">
                    {clusters.find(c => c.id === selectedSubcluster.clusterId)?.name}
                  </div>
                </div>

                {/* Секция Запросы (развёрнута по умолчанию) */}
                <div className="border-b border-white/5">
                  <button
                    onClick={() => setQueriesExpanded(!queriesExpanded)}
                    className="w-full px-2 py-1.5 flex items-center justify-between hover:bg-white/[0.02] transition-colors"
                  >
                    <span className="text-[9px] font-medium text-cyan-400 flex items-center gap-1.5">
                      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                      Запросы
                    </span>
                    <svg className={`w-3 h-3 text-white/30 transition-transform ${queriesExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  {queriesExpanded && (
                    <div className="px-2 pb-2">
                      <div className="bg-white/[0.02] rounded-lg p-2">
                        <div className="text-[9px] text-white/30 mb-1">Сгенерированные запросы</div>
                        <div className="text-[10px] text-white/50">
                          Модели: {selectedConfig?.models.length || 0} × Фильтры: {selectedConfig?.filters.length || 0}
                        </div>
                        <div className="text-lg font-semibold text-cyan-400 mt-1">
                          {(selectedConfig?.models.length || 0) * (selectedConfig?.filters.length || 0)} запросов
                        </div>
                        <button
                          onClick={() => goToResult(selectedSubcluster.clusterId, selectedSubcluster.subclusterId)}
                          className="w-full mt-2 px-2 py-1 bg-cyan-500/15 hover:bg-cyan-500/25 rounded text-[9px] text-cyan-400 transition-colors flex items-center justify-center gap-1"
                        >
                          <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <ellipse cx="12" cy="12" rx="9" ry="6" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                          Просмотр запросов
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Секция Настройки (свёрнута по умолчанию) */}
                <div className="flex-1 overflow-hidden flex flex-col">
                  <button
                    onClick={() => setSettingsExpanded(!settingsExpanded)}
                    className="w-full px-2 py-1.5 flex items-center justify-between hover:bg-white/[0.02] transition-colors border-b border-white/5"
                  >
                    <span className="text-[9px] font-medium text-white/40 flex items-center gap-1.5">
                      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                      Настройки
                      <span className="text-[8px] text-white/20">({selectedConfig?.models.length || 0}M / {selectedConfig?.filters.length || 0}F)</span>
                    </span>
                    <svg className={`w-3 h-3 text-white/30 transition-transform ${settingsExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  
                  {settingsExpanded && (
                    <div className="flex-1 overflow-y-auto">
                      <div className="p-2 border-b border-white/5">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[9px] font-medium text-white/40 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                            Модели
                          </span>
                          <span className="text-[9px] text-green-400">{selectedConfig?.models.length || 0}</span>
                        </div>
                        <div className="space-y-0.5 max-h-24 overflow-y-auto">
                          {searchModels.length === 0 ? (
                            <p className="text-[9px] text-white/20 py-1">Нет моделей</p>
                          ) : searchModels.map(m => (
                            <button
                              key={m.id}
                              onClick={() => toggleModel(m.id)}
                              className={`w-full flex items-center gap-1.5 px-1.5 py-1 rounded text-left transition-colors ${
                                selectedConfig?.models.includes(m.id) ? 'bg-green-500/15 text-green-400' : 'hover:bg-white/5 text-white/40'
                              }`}
                            >
                              <div className={`w-2.5 h-2.5 rounded-sm border flex items-center justify-center ${
                                selectedConfig?.models.includes(m.id) ? 'bg-green-500 border-green-500' : 'border-white/20'
                              }`}>
                                {selectedConfig?.models.includes(m.id) && (
                                  <svg className="w-1.5 h-1.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><polyline points="20 6 9 17 4 12"/></svg>
                                )}
                              </div>
                              <span className="text-[9px] truncate">{m.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-2">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[9px] font-medium text-white/40 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                            Фильтры
                          </span>
                          <span className="text-[9px] text-orange-400">{selectedConfig?.filters.length || 0}/{filters.length}</span>
                        </div>
                        <div className="space-y-0.5 max-h-48 overflow-y-auto pr-0.5">
                          {filters.length === 0 ? (
                            <p className="text-[9px] text-white/20 py-1">Нет фильтров</p>
                          ) : filters.map((f, idx) => (
                            <button
                              key={f.id}
                              onClick={() => toggleFilter(f.id)}
                              className={`w-full flex items-center gap-1.5 px-1.5 py-0.5 rounded text-left transition-colors ${
                                selectedConfig?.filters.includes(f.id) ? 'bg-orange-500/15 text-orange-400' : 'hover:bg-white/5 text-white/40'
                              }`}
                            >
                              <div className={`w-2.5 h-2.5 rounded-sm border flex items-center justify-center flex-shrink-0 ${
                                selectedConfig?.filters.includes(f.id) ? 'bg-orange-500 border-orange-500' : 'border-white/20'
                              }`}>
                                {selectedConfig?.filters.includes(f.id) && (
                                  <svg className="w-1.5 h-1.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><polyline points="20 6 9 17 4 12"/></svg>
                                )}
                              </div>
                              <span className="text-[8px] text-white/20 w-3">{String(idx + 1).padStart(2, '0')}</span>
                              <span className="text-[9px] truncate flex-1">{f.name}</span>
                              <span className="text-[8px] text-white/15">{f.items.length}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-2 border-t border-white/5">
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => {
                              if (selectedConfig) {
                                saveConfig({ ...selectedConfig, models: [], filters: [] });
                              }
                            }}
                            className="flex-1 px-2 py-1.5 bg-red-500/15 hover:bg-red-500/25 rounded text-[9px] text-red-400 transition-colors"
                          >
                            Очистить
                          </button>
                          <button
                            onClick={() => {
                              if (selectedConfig) {
                                const allFilterIds = filters.map(f => f.id);
                                saveConfig({ ...selectedConfig, filters: allFilterIds });
                              }
                            }}
                            className="flex-1 px-2 py-1.5 bg-orange-500/15 hover:bg-orange-500/25 rounded text-[9px] text-orange-400 transition-colors"
                          >
                            Все фильтры
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center p-4">
                <div className="text-center">
                  <div className="w-12 h-12 mx-auto mb-2 rounded-xl bg-white/5 flex items-center justify-center">
                    <svg className="w-6 h-6 text-white/15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/>
                    </svg>
                  </div>
                  <p className="text-[10px] text-white/30">Выберите подкластер на карте</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
