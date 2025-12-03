import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const HISTORY_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы\\История';
const HISTORY_FILE = path.join(HISTORY_PATH, 'history.json');

interface HistoryItem {
  id: string;
  timestamp: number;
  type: string;
  description: string;
  details?: string;
}

export async function GET() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) {
      return NextResponse.json([]);
    }
    
    const content = fs.readFileSync(HISTORY_FILE, 'utf-8');
    const history: HistoryItem[] = JSON.parse(content);
    
    return NextResponse.json(history);
  } catch (error) {
    console.error('Error reading history:', error);
    return NextResponse.json([]);
  }
}

export async function DELETE() {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      fs.unlinkSync(HISTORY_FILE);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error clearing history:', error);
    return NextResponse.json({ error: 'Failed to clear history' }, { status: 500 });
  }
}
