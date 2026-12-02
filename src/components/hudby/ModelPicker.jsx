import { ChatModelPicker } from "./ChatComposer";

export default function ModelPicker({
  models = [],
  value,
  onChange,
  disabled = false,
  loading = false,
  error = "",
  onRetry,
  preferAbove = false,
  alignRight = false,
}) {
  return (
    <div className="hudby-studio-model-picker">
      <ChatModelPicker
        value={value || ""}
        options={models}
        onChange={onChange}
        required
        disabled={disabled || loading}
        showLabel={false}
        portalDropdown
        preferAbove={preferAbove}
        alignRight={alignRight}
        showAllModels
      />
      {error && (
        <div className="hudby-studio-model-picker__error" role="status">
          <span>{error}</span>
          {onRetry && <button type="button" onClick={onRetry} disabled={loading}>Retry</button>}
        </div>
      )}
    </div>
  );
}
