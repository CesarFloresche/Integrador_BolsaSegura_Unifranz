import ast
import getpass
import os
import re
import shutil
from pathlib import Path


# El bloque se interpreta para extraer los datos; nunca se ejecuta como Python.
ROBOFLOW_CODE = '''
from roboflow import Roboflow
rf = Roboflow(api_key="")
project = rf.workspace("TU_WORKSPACE").project("TU_PROYECTO")
version = project.version(1)
dataset = version.download("yolov8")
'''

# Ajustes de entrenamiento. YOLO11 puede entrenar datasets en formato YOLOv8.
BASE_MODEL = "yolo11s.pt"
EPOCHS = 100
IMAGE_SIZE = 640
BATCH_SIZE = 16

SERVER_DIR = Path(__file__).resolve().parent
RUNS_DIR = SERVER_DIR / "runs" / "detect"


def parse_roboflow_code(code):
    tree = ast.parse(code)

    def find_call(attribute):
        calls = [
            node
            for node in ast.walk(tree)
            if isinstance(node, ast.Call)
            and isinstance(node.func, ast.Attribute)
            and node.func.attr == attribute
        ]
        if len(calls) != 1 or not calls[0].args:
            raise ValueError(f"El bloque debe tener una sola llamada .{attribute}(...).")
        return calls[0].args[0]

    workspace = find_call("workspace")
    project = find_call("project")
    version = find_call("version")
    export_format = find_call("download")
    if not all(isinstance(value, ast.Constant) for value in (workspace, project, version, export_format)):
        raise ValueError("Usa valores directos entre comillas y un numero para la version.")
    if not isinstance(workspace.value, str) or not isinstance(project.value, str):
        raise ValueError("Workspace y proyecto deben ser textos.")
    if not isinstance(version.value, int) or isinstance(version.value, bool) or version.value < 1:
        raise ValueError("La version de Roboflow debe ser un entero positivo.")
    if not isinstance(export_format.value, str) or not export_format.value:
        raise ValueError("El formato debe ser un texto, por ejemplo 'yolov8'.")

    constructors = [
        node
        for node in ast.walk(tree)
        if isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id == "Roboflow"
    ]
    if len(constructors) > 1:
        raise ValueError("El bloque debe tener una sola llamada Roboflow(...).")
    embedded_api_key = ""
    if constructors:
        for keyword in constructors[0].keywords:
            if keyword.arg == "api_key" and isinstance(keyword.value, ast.Constant):
                if isinstance(keyword.value.value, str):
                    embedded_api_key = keyword.value.value
                    break

    return (
        workspace.value,
        project.value,
        version.value,
        export_format.value,
        embedded_api_key,
    )


def train_roboflow(code, api_key="", progress_callback=None):
    from roboflow import Roboflow
    from ultralytics import YOLO

    workspace, project_name, version_number, export_format, embedded_api_key = (
        parse_roboflow_code(code)
    )
    api_key = api_key.strip() or embedded_api_key.strip()
    if not api_key:
        raise ValueError("Indica tu API key de Roboflow en el formulario.")

    project_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", project_name).strip("_-").lower()
    if not project_slug:
        raise ValueError("El nombre del proyecto Roboflow no es válido.")
    output_filename = f"best_{project_slug[:40]}_v{version_number}.pt"

    def report(message, progress=None):
        if progress_callback:
            progress_callback(message, progress)

    report(
        f"Descargando {workspace}/{project_name}, versión {version_number} "
        f"en formato {export_format}...",
        5,
    )
    rf = Roboflow(api_key=api_key)
    project = rf.workspace(workspace).project(project_name)
    dataset = project.version(version_number).download(export_format)
    data_yaml = Path(dataset.location) / "data.yaml"
    if not data_yaml.is_file():
        raise FileNotFoundError(f"Roboflow no dejó el archivo esperado: {data_yaml}")

    run_name = f"bioscan_{Path(output_filename).stem}"
    report(f"Dataset descargado. Entrenando con {BASE_MODEL}...", 10)
    model = YOLO(BASE_MODEL)

    def on_epoch_end(trainer):
        current_epoch = trainer.epoch + 1
        total_epochs = trainer.epochs
        progress = 10 + round(current_epoch / total_epochs * 85)
        report(f"Época {current_epoch}/{total_epochs}", progress)

    model.add_callback("on_train_epoch_end", on_epoch_end)
    model.train(
        data=str(data_yaml),
        epochs=EPOCHS,
        imgsz=IMAGE_SIZE,
        batch=BATCH_SIZE,
        workers=0,
        project=str(RUNS_DIR),
        name=run_name,
        exist_ok=True,
    )

    best_weights = Path(model.trainer.best)
    if not best_weights.is_file() or best_weights.stat().st_size == 0:
        raise FileNotFoundError(f"No se generó un checkpoint best.pt válido: {best_weights}")

    report("Entrenamiento terminado. Cargando el modelo para BioScan...", 97)
    trained_model = YOLO(str(best_weights))
    output_path = SERVER_DIR / output_filename
    temporary_path = SERVER_DIR / f".{output_filename}.tmp"
    try:
        shutil.copyfile(best_weights, temporary_path)
        os.replace(temporary_path, output_path)
    finally:
        if temporary_path.exists():
            temporary_path.unlink()

    return output_path, trained_model


def main():
    _, _, _, _, embedded_api_key = parse_roboflow_code(ROBOFLOW_CODE)
    api_key = os.environ.get("ROBOFLOW_API_KEY") or embedded_api_key or getpass.getpass(
        "Pega tu API key privada de Roboflow (no se mostrará): "
    )
    output_path, trained_model = train_roboflow(ROBOFLOW_CODE, api_key)
    print(f"Clases del modelo entrenado: {trained_model.names}")
    print(f"\nModelo listo para el backend: {output_path}")
    print("Reinicia servidor_yolo/app.py para cargar el modelo nuevo.")


if __name__ == "__main__":
    main()