import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';
const RESULTS_PATH = path.join(BASE_PATH, 'Результаты подкластеров');

interface SubclusterStats {
  subclusterId: string;
  queriesCount: number;
  filteredCount: number;
  totalImpressions: number;
  updatedAt: string | null;
}

export async function GET() {
  try {
    const stats: Record<string, SubclusterStats> = {};
    
    if (!fs.existsSync(RESULTS_PATH)) {
      return NextResponse.json(stats);
    }
    
    const files = fs.readdirSync(RESULTS_PATH).filter(f => f.endsWith('.json'));
    
    for (const file of files) {
      try {
        const filePath = path.join(RESULTS_PATH, file);
        const content = fs.readFileSync(filePath, 'utf-8');
        const data = JSON.parse(content);
        
        if (data.subclusterId) {
          stats[data.subclusterId] = {
            subclusterId: data.subclusterId,
            queriesCount: data.queries?.length || 0,
            filteredCount: data.filteredQueries?.length || 0,
            totalImpressions: data.totalImpressions || 0,
            updatedAt: data.updatedAt || null,
          };
        }
      } catch {
        // Skip invalid files
      }
    }
    
    return NextResponse.json(stats);
  } catch (error) {
    console.error('Error reading subcluster stats:', error);
    return NextResponse.json({});
  }
}
