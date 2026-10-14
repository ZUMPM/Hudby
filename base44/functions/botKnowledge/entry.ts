import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

const MAX_DOC_CHARS = 60000;

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    // ─── Upload a knowledge file: server-side upload + ownership record ───
    // Files are uploaded through the backend so ownership is tracked server-side
    // in the KnowledgeFile entity, not in the client-editable knowledge_docs array.
    if (action === 'upload_file') {
      const { file_data, filename, mime_type } = body;
      if (!file_data || !filename) return Response.json({ error: 'file_data and filename are required' }, { status: 400 });

      // Decode base64 → Blob for UploadPrivateFile.
      const b64 = String(file_data).includes(',') ? String(file_data).split(',')[1] : String(file_data);
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const file = new Blob([bytes], { type: mime_type || 'application/octet-stream' });

      const uploadRes = await base44.asServiceRole.integrations.Core.UploadPrivateFile({ file });
      const file_uri = uploadRes.file_uri;

      // Record ownership server-side — this is the trust boundary, not knowledge_docs.
      await base44.asServiceRole.entities.KnowledgeFile.create({ file_uri, user_id: user.id });

      return Response.json({ file_uri });
    }

    // ─── Read a knowledge file: ownership verified via KnowledgeFile entity ───
    const { file_uri, filename } = body;
    if (!file_uri) return Response.json({ error: 'file_uri is required' }, { status: 400 });

    // Verify ownership via the server-managed KnowledgeFile entity, NOT the
    // client-editable knowledge_docs array (which can be fabricated via botDirectory save).
    const kfPage = await base44.asServiceRole.entities.KnowledgeFile.filter(
      { file_uri, user_id: user.id }, { limit: 1 }
    );
    if (!kfPage.items?.length) return Response.json({ error: 'File not found or not owned by you' }, { status: 403 });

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