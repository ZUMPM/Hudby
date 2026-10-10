import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

const MAX_DOC_CHARS = 60000;

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { file_uri, filename } = body;

    if (!file_uri) return Response.json({ error: 'file_uri is required' }, { status: 400 });

    const name = (filename || file_uri).toLowerCase();
    const isText = name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.markdown');
    const isPdf = name.endsWith('.pdf');

    if (!isText && !isPdf) {
      return Response.json({
        error: 'Unsupported file type. Please upload TXT, Markdown, or PDF files. For DOCX, convert to PDF or paste the text directly.',
      }, { status: 400 });
    }

    // Create signed URL for the private file
    const signedRes = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
      file_uri, expires_in: 300,
    });
    const signedUrl = signedRes.signed_url;

    let text = '';

    if (isText) {
      const res = await fetch(signedUrl, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) return Response.json({ error: 'Failed to read file' }, { status: 502 });
      text = await res.text();
    } else {
      // PDF — use extraction integration
      const extractRes = await base44.asServiceRole.integrations.Core.ExtractDataFromUploadedFile({
        file_url: signedUrl,
        json_schema: {
          type: 'object',
          properties: {
            text: { type: 'string', description: 'The full text content of the document, preserving all information' },
          },
          required: ['text'],
        },
      });
      if (extractRes.status === 'error' || !extractRes.output) {
        return Response.json({ error: extractRes.details || 'Failed to extract text from PDF' }, { status: 422 });
      }
      text = typeof extractRes.output === 'string' ? extractRes.output : (extractRes.output.text || '');
    }

    if (!text.trim()) {
      return Response.json({ error: 'No readable text found in this file' }, { status: 422 });
    }

    // Truncate if too large
    if (text.length > MAX_DOC_CHARS) {
      text = text.slice(0, MAX_DOC_CHARS) + '\n\n[...document truncated at ' + MAX_DOC_CHARS + ' characters]';
    }

    return Response.json({ success: true, text });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}