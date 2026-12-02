import ModelPicker from "./ModelPicker";

export default function VideoModelPicker(props) {
  return (
    <ModelPicker
      {...props}
      kind="video"
      models={props.options || []}
      preferAbove={props.preferAbove ?? true}
      alignRight={props.alignRight ?? true}
      loading={props.loading ?? Boolean(props.disabled && !(props.options || []).length)}
    />
  );
}
