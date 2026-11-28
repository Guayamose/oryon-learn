import type { APIRoute } from 'astro';
import { graphData } from '@/components/graph/graph-data';
export const GET: APIRoute = async () => new Response(JSON.stringify(await graphData('es')), { headers: { 'Content-Type': 'application/json' } });
