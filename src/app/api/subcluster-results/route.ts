import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';
const RESULTS_PATH = path.join(BASE_PATH, 'Результаты подкластеров');

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }
    
    if (!fs.existsSync(RESULTS_PATH)) {
      return NextResponse.json({ error: 'Results folder not found' }, { status: 404 });
    }
    
    const filePath = path.join(RESULTS_PATH, `${id}.json`);
    
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Result not found' }, { status: 404 });
    }
    
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(content);
    
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error reading subcluster result:', error);
    return NextResponse.json({ error: 'Failed to read result' }, { status: 500 });
  }
}
