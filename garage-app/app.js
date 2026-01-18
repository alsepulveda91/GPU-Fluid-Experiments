const video = document.getElementById("video");
const overlay = document.getElementById("overlay");
const startCameraBtn = document.getElementById("startCamera");
const captureBtn = document.getElementById("capture");
const uploadInput = document.getElementById("upload");
const itemsList = document.getElementById("items");
const addItemBtn = document.getElementById("addItem");
const manualItemInput = document.getElementById("manualItem");
const clearItemsBtn = document.getElementById("clearItems");
const modelStatus = document.getElementById("modelStatus");
const cameraStatus = document.getElementById("cameraStatus");
const qrForm = document.getElementById("qrForm");
const qrCanvas = document.getElementById("qr");
const payloadOutput = document.getElementById("payload");
const printQrBtn = document.getElementById("printQr");

let model = null;
let stream = null;
const detectedItems = new Map();

const setupOverlay = () => {
  overlay.width = video.clientWidth * window.devicePixelRatio;
  overlay.height = video.clientHeight * window.devicePixelRatio;
};

const updateList = () => {
  itemsList.innerHTML = "";
  Array.from(detectedItems.entries()).forEach(([label, count]) => {
    const li = document.createElement("li");
    li.textContent = `${label} x${count}`;

    const removeBtn = document.createElement("button");
    removeBtn.textContent = "Eliminar";
    removeBtn.addEventListener("click", () => {
      detectedItems.delete(label);
      updateList();
    });

    li.appendChild(removeBtn);
    itemsList.appendChild(li);
  });
};

const addItem = (label) => {
  if (!label) return;
  const normalized = label.trim();
  if (!normalized) return;
  detectedItems.set(normalized, (detectedItems.get(normalized) || 0) + 1);
  updateList();
};

const drawPredictions = (predictions) => {
  const context = overlay.getContext("2d");
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, overlay.width, overlay.height);
  context.scale(window.devicePixelRatio, window.devicePixelRatio);
  context.lineWidth = 2;
  context.font = "14px Inter, sans-serif";

  predictions.forEach((prediction) => {
    const [x, y, width, height] = prediction.bbox;
    context.strokeStyle = "#3d6af2";
    context.fillStyle = "rgba(61, 106, 242, 0.2)";
    context.fillRect(x, y, width, height);
    context.strokeRect(x, y, width, height);
    context.fillStyle = "#111827";
    context.fillText(
      `${prediction.class} (${Math.round(prediction.score * 100)}%)`,
      x,
      y > 10 ? y - 6 : 10
    );
  });
};

const detectFrame = async (source) => {
  if (!model) return;
  const predictions = await model.detect(source);
  drawPredictions(predictions);
  predictions
    .filter((prediction) => prediction.score > 0.55)
    .forEach((prediction) => addItem(prediction.class));
};

const startCamera = async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });
    video.srcObject = stream;
    cameraStatus.textContent = "Cámara: conectada";
    await video.play();
    setupOverlay();
  } catch (error) {
    cameraStatus.textContent = "Cámara: sin acceso";
    console.error(error);
  }
};

const captureSnapshot = async () => {
  if (!video.videoWidth) return;
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = video.videoWidth;
  tempCanvas.height = video.videoHeight;
  const context = tempCanvas.getContext("2d");
  context.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
  await detectFrame(tempCanvas);
};

const handleUpload = async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const img = new Image();
  img.src = URL.createObjectURL(file);
  img.onload = async () => {
    await detectFrame(img);
    URL.revokeObjectURL(img.src);
  };
};

const generatePayload = () => {
  const boxName = document.getElementById("boxName").value.trim();
  const location = document.getElementById("location").value.trim();
  const notes = document.getElementById("notes").value.trim();
  const items = Array.from(detectedItems.entries()).map(([label, count]) => ({
    label,
    count,
  }));

  return {
    boxName,
    location,
    notes,
    items,
    updatedAt: new Date().toISOString(),
  };
};

const renderQr = (payload) => {
  const text = JSON.stringify(payload, null, 2);
  payloadOutput.textContent = text;

  new QRious({
    element: qrCanvas,
    value: text,
    size: 220,
  });
};

const loadModel = async () => {
  modelStatus.textContent = "Modelo: cargando...";
  model = await cocoSsd.load();
  modelStatus.textContent = "Modelo: listo";
};

startCameraBtn.addEventListener("click", startCamera);

captureBtn.addEventListener("click", async () => {
  await captureSnapshot();
});

uploadInput.addEventListener("change", handleUpload);

addItemBtn.addEventListener("click", () => {
  addItem(manualItemInput.value);
  manualItemInput.value = "";
  manualItemInput.focus();
});

manualItemInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    addItem(manualItemInput.value);
    manualItemInput.value = "";
  }
});

clearItemsBtn.addEventListener("click", () => {
  detectedItems.clear();
  updateList();
});

qrForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const payload = generatePayload();
  renderQr(payload);
});

printQrBtn.addEventListener("click", () => {
  window.print();
});

window.addEventListener("resize", setupOverlay);

loadModel().catch((error) => {
  modelStatus.textContent = "Modelo: error al cargar";
  console.error(error);
});
