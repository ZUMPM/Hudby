import { handleChatCompletion } from '../../../../shared/apiChatHandler.ts';

export default async function(req: Request): Promise<Response> {
  return handleChatCompletion(req);
}