// A selected model is a strict choice. Auto routers may route internally at
// OpenRouter, but HUDBY must never replace the selected model with another
// model after a capability or availability failure.
export function shouldAllowCrossModelFallback(_source, _selectedModel) {
  return false;
}

export function selectedModelMatchesResponse(selectedModel, actualModel) {
  if (!actualModel) return false;
  const normalize = (value) => String(value || "").toLowerCase().split(":")[0];
  return normalize(selectedModel) === normalize(actualModel);
}

export function getChatModelCapabilities(model) {
  const supportedParameters = Array.isArray(model?.supported_parameters)
    ? model.supported_parameters
    : null;
  const inputModalities = Array.isArray(model?.architecture?.input_modalities)
    ? model.architecture.input_modalities
    : null;
  const modelId = String(model?.id || "").toLowerCase();
  // OpenRouter documents Auto as accepting text, images, audio, files, and
  // video. Its synthetic catalogue entry has no per-model architecture object,
  // so preserve this documented router capability without broadening unknown
  // fixed models. Auto Code remains conservative until its input contract is
  // explicitly documented.
  const isDocumentedMultimodalRouter = ["openrouter/auto", "openrouter/auto-beta"].includes(modelId);

  // Unknown capability metadata must fail closed for optional features. Basic
  // text chat remains available; the backend still validates every requested
  // capability against OpenRouter before sending a provider request.
  return {
    supportsTools: supportedParameters ? supportedParameters.includes("tools") : false,
    supportsImages: isDocumentedMultimodalRouter || (inputModalities ? inputModalities.includes("image") : false),
  };
}
