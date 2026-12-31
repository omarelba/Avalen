// Intentional exact matches. A variation is not interchangeable with a prescribed lift.
// Coach attachments always take precedence. See public/form/SOURCES.md.
const clips = {
  "Bench press": {
    "src": "/form/bench.mp4",
    "source": "https://wger.de/media/exercise-video/73/332ccc3a-dd4d-4f75-b8b3-ef9dac393f66.mp4",
    "author": "Goulart"
  },
  "Incline dumbbell press": {
    "src": "/form/incline.mp4",
    "source": "https://wger.de/media/exercise-video/537/e8987644-a057-43e4-a404-b9794dfe23ad.mp4",
    "author": "Goulart"
  },
  "Seated cable row": {
    "src": "/form/row.mp4",
    "source": "https://wger.de/media/exercise-video/1117/164a6d0d-dacf-44f3-81f1-8e74a35b0300.mp4",
    "author": "Goulart"
  },
  "Lateral raise": {
    "src": "/form/raise.mp4",
    "source": "https://wger.de/media/exercise-video/348/db747ec0-6f38-4735-a0e4-5e5048a7536c.mp4",
    "author": "Goulart"
  },
  "Triceps pushdown": {
    "src": "/form/pushdown.mp4",
    "source": "https://wger.de/media/exercise-video/660/8dd24e01-ea03-4140-9ffd-361f74ebe38f.MP4",
    "author": "Goulart"
  },
  "Back squat": {
    "src": "/form/squat.mp4",
    "source": "https://wger.de/media/exercise-video/615/341081aa-218d-4011-8e71-fe3ffde3a20e.mp4",
    "author": "Goulart"
  },
  "Romanian deadlift": {
    "src": "/form/rdl.mp4",
    "source": "https://wger.de/media/exercise-video/507/b683ff23-5eb7-4631-bd82-12ca7cd61165.mp4",
    "author": "Goulart"
  },
  "Walking lunge": {
    "src": "/form/lunge.mp4",
    "source": "https://wger.de/media/exercise-video/206/bbf28534-6771-4bb3-934a-e8a7cb7961b8.mp4",
    "author": "Goulart"
  },
  "Calf raise": {
    "src": "/form/calf.mp4",
    "source": "https://wger.de/media/exercise-video/622/53776e4d-a2f3-4042-b3c1-b0f2be2d99af.mp4",
    "author": "Goulart"
  }
};
export function formVideo(exercise) {
  if (!exercise || exercise.imageFile || exercise.videoFile) return null;
  const item = Object.hasOwn(clips,exercise.name) ? clips[exercise.name] : null;
  return item;
}
