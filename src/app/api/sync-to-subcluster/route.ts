import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';
const RESULTS_PATH = path.join(BASE_PATH, 'Результаты');
const SUBCLUSTER_RESULTS_PATH = path.join(BASE_PATH, 'Результаты подкластеров');
const FILTERS_PATH = path.join(BASE_PATH, 'База знаний');

interface SearchResult {
  query: string;
  count: number;
}

interface SubclusterResult {
  subclusterId: string;
  subclusterName: string;
  clusterId: string;
  clusterName: string;
  models: string[];
  filters: string[];
  queries: SearchResult[];
  filteredQueries: SearchResult[];
  totalImpressions: number;
  updatedAt: string;
  sourceResultId?: string;
}

// Загрузка фильтра (минус-слов)
function loadFilter(filterId: string): string[] {
  try {
    const possiblePaths = [
      path.join(FILTERS_PATH, filterId),
      path.join(FILTERS_PATH, 'Кластер 1 - Тип тура', filterId),
      path.join(BASE_PATH, 'Фильтры', filterId),
    ];
    
    for (const filterPath of possiblePaths) {
      if (fs.existsSync(filterPath)) {
        const stat = fs.statSync(filterPath);
        if (stat.isDirectory()) {
          const items: string[] = [];
          const files = fs.readdirSync(filterPath);
          for (const file of files) {
            const filePath = path.join(filterPath, file);
            if (fs.statSync(filePath).isFile()) {
              const content = fs.readFileSync(filePath, 'utf-8');
              content.split('\n').forEach(line => {
                const word = line.trim().toLowerCase();
                if (word) items.push(word);
              });
            }
          }
          return items;
        } else {
          const content = fs.readFileSync(filterPath, 'utf-8');
          return content.split('\n').map(line => line.trim().toLowerCase()).filter(Boolean);
        }
      }
    }
    return [];
  } catch {
    return [];
  }
}

// Фильтрация запросов
function filterQueries(queries: SearchResult[], minusWords: Set<string>): SearchResult[] {
  if (minusWords.size === 0) return queries;
  
  const wordsArray = Array.from(minusWords);
  
  return queries.filter(item => {
    const queryLower = item.query.toLowerCase();
    for (let i = 0; i < wordsArray.length; i++) {
      if (queryLower.includes(wordsArray[i])) {
        return false;
      }
    }
    return true;
  });
}

// Сохранение результата подкластера
function saveSubclusterResult(result: SubclusterResult) {
  try {
    if (!fs.existsSync(SUBCLUSTER_RESULTS_PATH)) {
      fs.mkdirSync(SUBCLUSTER_RESULTS_PATH, { recursive: true });
    }
    
    const fileName = `${result.subclusterId.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_')}.json`;
    const filePath = path.join(SUBCLUSTER_RESULTS_PATH, fileName);
    fs.writeFileSync(filePath, JSON.stringify(result, null, 2), 'utf-8');
    
    console.log(`[sync-to-subcluster] Saved result to: ${filePath}`);
    return true;
  } catch (error) {
    console.error('Error saving subcluster result:', error);
    return false;
  }
}

/**
 * POST /api/sync-to-subcluster
 * 
 * Синхронизирует результаты поиска с подкластером.
 * Принимает:
 * - resultId: ID результата поиска (из папки Результаты)
 * - subclusterId: ID подкластера (например "Кластер 1 - Тип тура_На 1 день")
 * - subclusterName: Название подкластера
 * - clusterId: ID кластера
 * - clusterName: Название кластера
 * - models: массив ID моделей
 * - filters: массив ID фильтров
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { resultId, subclusterId, subclusterName, clusterId, clusterName, models, filters } = body;

    console.log('[sync-to-subcluster] Request:', { resultId, subclusterId, subclusterName, models, filters });

    if (!resultId) {
      return NextResponse.json({ error: 'resultId is required' }, { status: 400 });
    }

    if (!subclusterId) {
      return NextResponse.json({ error: 'subclusterId is required' }, { status: 400 });
    }

    // Загружаем результат поиска
    const resultFile = path.join(RESULTS_PATH, `${resultId}.json`);
    
    if (!fs.existsSync(resultFile)) {
      console.log(`[sync-to-subcluster] Result file not found: ${resultFile}`);
      return NextResponse.json({ error: 'Result not found' }, { status: 404 });
    }

    const resultData = JSON.parse(fs.readFileSync(resultFile, 'utf-8'));
    const queries: SearchResult[] = resultData.items || [];

    console.log(`[sync-to-subcluster] Loaded ${queries.length} queries from result`);

    // Загружаем все фильтры и собираем минус-слова
    const allMinusWords = new Set<string>();
    
    if (filters && filters.length > 0) {
      for (const filterId of filters) {
        const words = loadFilter(filterId);
        words.forEach(w => allMinusWords.add(w));
      }
      console.log(`[sync-to-subcluster] Loaded ${allMinusWords.size} minus words from ${filters.length} filters`);
    }

    // Фильтруем запросы
    const filteredQueries = filterQueries(queries, allMinusWords);
    const totalImpressions = filteredQueries.reduce((sum, q) => sum + q.count, 0);

    console.log(`[sync-to-subcluster] After filtering: ${filteredQueries.length} queries, ${totalImpressions} impressions`);

    // Формируем результат для подкластера
    const subclusterResult: SubclusterResult = {
      subclusterId,
      subclusterName: subclusterName || subclusterId,
      clusterId: clusterId || '',
      clusterName: clusterName || '',
      models: models || [],
      filters: filters || [],
      queries,
      filteredQueries,
      totalImpressions,
      updatedAt: new Date().toISOString(),
      sourceResultId: resultId,
    };

    // Сохраняем
    const saved = saveSubclusterResult(subclusterResult);

    if (!saved) {
      return NextResponse.json({ error: 'Failed to save subcluster result' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      subclusterId,
      queriesCount: queries.length,
      filteredCount: filteredQueries.length,
      totalImpressions,
    });
  } catch (error) {
    console.error('[sync-to-subcluster] Error:', error);
    return NextResponse.json(
      { error: 'Sync failed', message: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
