export default function StudioSettingsSkeleton() {
  return (
    <div className="studio-settings-skeleton" role="status" aria-label="Loading settings">
      <div className="studio-settings-skeleton__section">
        <span className="studio-settings-skeleton__label" />
        <span className="studio-settings-skeleton__control" />
      </div>
      <div className="studio-settings-skeleton__section">
        <span className="studio-settings-skeleton__label" />
        <span className="studio-settings-skeleton__control studio-settings-skeleton__control--tiles" />
      </div>
      <div className="studio-settings-skeleton__section">
        <span className="studio-settings-skeleton__label" />
        <span className="studio-settings-skeleton__control" />
      </div>
      <div className="studio-settings-skeleton__section">
        <span className="studio-settings-skeleton__label" />
        <span className="studio-settings-skeleton__control studio-settings-skeleton__control--short" />
      </div>
    </div>
  );
}
