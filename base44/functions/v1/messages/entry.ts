import { handleMessages } from '../../../shared/apiChatHandler.ts';

export default async function(req: Request): Promise<Response> {
  return handleMessages(req);
}