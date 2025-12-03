import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';

interface Query {
  id: string;
  text: string;
  impressions?: number;
  source?: string;
}

export async function GET() {
  try {
    const queries: Query[] = [];
    const seenTexts = new Set<string>();
    
    // Read from data_*.json files (primary source with impressions)
    const files = fs.readdirSync(BASE_PATH);
    for (const file of files) {
      if (!file.startsWith('data_') || !file.endsWith('.json')) continue;
      
      const filePath = path.join(BASE_PATH, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      
      try {
        const data = JSON.parse(content);
        // Support both formats: topRequests (new) and phrases (old)
        const requests = data.topRequests || data.phrases || [];
        
        if (Array.isArray(requests)) {
          requests.forEach((item: { phrase: string; count?: number; impressions?: number }, index: number) => {
            const text = item.phrase?.toLowerCase().trim();
            if (text && !seenTexts.has(text)) {
              seenTexts.add(text);
              queries.push({
                id: `${file}-${index}`,
                text: item.phrase,
                impressions: item.count || item.impressions,
                source: file,
              });
            }
          });
        }
      } catch {
        // Skip invalid JSON
      }
    }

    // Read from ALL_CLEAN.txt if exists (queries without impressions)
    const cleanPath = path.join(BASE_PATH, 'ALL_CLEAN.txt');
    if (fs.existsSync(cleanPath)) {
      const content = fs.readFileSync(cleanPath, 'utf-8');
      const lines = content.split('\n').map((s: string) => s.trim()).filter(Boolean);
      
      lines.forEach((line: string, index: number) => {
        const text = line.toLowerCase();
        if (!seenTexts.has(text)) {
          seenTexts.add(text);
          queries.push({
            id: `clean-${index}`,
            text: line,
            source: 'ALL_CLEAN.txt',
          });
        }
      });
    }

    // Sort by impressions (descending)
    queries.sort((a, b) => (b.impressions || 0) - (a.impressions || 0));

    return NextResponse.json(queries);
  } catch (error) {
    console.error('Error reading queries:', error);
    return NextResponse.json([]);
  }
}
