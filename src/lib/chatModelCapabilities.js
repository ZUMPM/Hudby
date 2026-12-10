export function shouldAllowCrossModelFallback(source, selectedModel) {
  return source === "code" || String(selectedModel || "") === "openrouter/auto-beta";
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

  // Unknown metadata must not disable features speculatively. The backend remains
  // authoritative and validates the actual OpenRouter request.
  return {
    supportsTools: supportedParameters ? supportedParameters.includes("tools") : true,
    supportsImages: inputModalities ? inputModalities.includes("image") : true,
  };
}
