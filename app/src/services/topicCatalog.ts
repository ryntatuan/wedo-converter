import type { Catalog, CourseSummary, LessonSummary } from '../types/content';

interface TopicDef {
  id: string;
  title: string;
  description: string;
  keys: string[];
}

const TOPICS: TopicDef[] = [
  {
    id: 'topic-starter',
    title: '1. Làm quen & Khởi động',
    description: 'Những mô hình đơn giản, nhanh gọn giúp con làm quen động cơ và cảm biến.',
    keys: [
      'wedo2-0-official-lego-core-set-45300/45300-easystart-m1',
      'wedo2-0-official-lego-core-set-45300/45300-easystart-m2',
      'wedo2-0-official-lego-core-set-45300/45300-easystart-m3',
      'wedo2-0-official-lego-core-set-45300/45300-easystart-m4',
      'wedo2-0-official-lego-core-set-45300/45300-p01-cody',
      'wedo2-0-official-lego-core-set-45300/45300-p01a-cody-with-motion-sensor',
      'wedo2-0-official-lego-core-set-45300/45300-p01b-cody-with-tilt-sensor',
    ],
  },
  {
    id: 'topic-mechanisms',
    title: '2. Cơ cấu Máy & Nguyên lý',
    description: 'Các cơ cấu chuyển động cơ bản: bánh răng, tay quay, đòn bẩy, ròng rọc, con quay...',
    keys: [
      'wedo2-0-official-lego-core-set-45300/45300-01-wobble',
      'wedo2-0-official-lego-core-set-45300/45300-02-drive',
      'wedo2-0-official-lego-core-set-45300/45300-03-crank',
      'wedo2-0-official-lego-core-set-45300/45300-04-walk',
      'wedo2-0-official-lego-core-set-45300/45300-05-spin',
      'wedo2-0-official-lego-core-set-45300/45300-06-flex',
      'wedo2-0-official-lego-core-set-45300/45300-07-reel',
      'wedo2-0-official-lego-core-set-45300/45300-08-lift',
      'wedo2-0-official-lego-core-set-45300/45300-09-grab',
      'wedo2-0-official-lego-core-set-45300/45300-10-push',
      'wedo2-0-official-lego-core-set-45300/45300-11-revolve',
      'wedo2-0-official-lego-core-set-45300/45300-12-steer',
      'wedo2-0-official-lego-core-set-45300/45300-13-sweep',
      'wedo2-0-official-lego-core-set-45300/45300-14-motion',
      'wedo2-0-official-lego-core-set-45300/45300-15-tilt',
      'wedo2-0-official-lego-core-set-45300/45300-16-turn',
    ],
  },
  {
    id: 'topic-robots-space',
    title: '3. Robot Thông minh & Vũ trụ',
    description: 'Chế tạo robot thám hiểm Milo, tàu Mặt Trăng, vệ tinh, robot đấu trường và cánh tay robot.',
    keys: [
      'wedo2-0-official-lego-core-set-45300/45300-16-milo',
      'wedo2-0-official-lego-core-set-45300/45300-16a-milo-arm-1',
      'wedo2-0-official-lego-core-set-45300/45300-16a-milo-arm-1-modified-24102016',
      'wedo2-0-official-lego-core-set-45300/45300-16a-milo-arm-2',
      'wedo2-0-official-lego-core-set-45300/45300-16a-milo-twins-3',
      'wedo2-0-official-lego-core-set-45300/45300-16a-luna-rover',
      'wedo2-0-official-lego-core-set-45300/45300-01a-pull',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/87-lunar-rover-steering',
      'wedo2-0-construction-manual-section-27/lesson-3-mobile-satellite',
      'wedo2-0-official-lego-core-set-45300/45300-15b-joystick',
      'wedo2-0-construction-manual-section-27/lesson-16-joystick',
      'wedo2-0-official-lego-core-set-45300/45300-09a-robotic-arm',
      'wedo2-0-early-course-12/small-glasses-robot',
      'wedo2-0-early-course-12/walking-robot',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/84-mobile-robot-wall-e-version',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/54-robot-vacuum-cleaner',
      'wedo2-0-latest-official-course-24-lessons-including-program/19-model-no-a088-walk-along-the-wall',
    ],
  },
  {
    id: 'topic-animals-nature',
    title: '4. Động vật & Thiên nhiên',
    description: 'Lắp ráp các loài vật, chim, côn trùng và khám phá thế giới tự nhiên quanh bé.',
    keys: [
      'wedo2-0-engineering-and-animals-10-lessons/crocodile',
      'wedo2-0-official-lego-core-set-45300/45300-04c-young-frog',
      'wedo2-0-official-lego-core-set-45300/45300-05a-flower',
      'wedo2-0-nature-engineers-12-lessons/bird',
      'wedo2-0-nature-engineers-12-lessons/frog',
      'wedo2-0-nature-engineers-12-lessons/turtle',
      '02-wedo2-0-ppt-45-sections/4',
      '02-wedo2-0-ppt-45-sections/4-2',
      '02-wedo2-0-ppt-45-sections/4a',
      'wedo2-0-self-developed-course-13-lessons/monkey',
      'wedo2-0-latest-official-course-24-lessons-including-program/1-pata',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/31-sheep-drawing-string-waves',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/42-the-donkey-pulling-the-mill',
    ],
  },
  {
    id: 'topic-dinosaurs',
    title: '5. Thế giới Khủng long',
    description: 'Phiêu lưu kỷ Jura cùng T-Rex, Thằn lằn bay, Rồng và sinh vật tiền sử!',
    keys: [
      'wedo2-0-self-developed-course-13-lessons/3b-dinosaur',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/t-rex',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/20-parasaurolophus',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/57-plesiosaur',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/71-pteranodon',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/39-arthrithorax',
      'wedo2-0-dinosaur-series-12-lessons/dino-x-67-page',
      'wedo2-0-dinosaur-series-12-lessons/meganeura-page-152',
      'wedo2-0-dinosaur-series-12-lessons/parasaurolophus-page-142',
      'wedo2-0-dinosaur-series-12-lessons/plesiosaur-page-134',
      'wedo2-0-dinosaur-series-12-lessons/stegosaurus-page-135',
    ],
  },
  {
    id: 'topic-vehicles',
    title: '6. Xe cộ & Phương tiện',
    description: 'Lắp xe đua tốc độ, xe tải, tàu hỏa, máy bay, tàu thủy và xe công trình.',
    keys: [
      'wedo2-0-official-lego-core-set-45300/45300-02a-race-car',
      'wedo2-0-official-lego-core-set-45300/45300-7a-helicopter',
      'wedo2-0-official-lego-core-set-45300/45300-08a-recycling-truck',
      'wedo2-0-early-course-12/the-bus',
      'wedo2-0-construction-manual-section-27/lesson-27-driving',
      '18th-bionic-engineering-building-diagram/10forklift',
      '18th-bionic-engineering-building-diagram/9-harvester',
      '18th-bionic-engineering-building-diagram/20-christmas-carriage',
      'wedo2-0-self-developed-course-13-lessons/forklift',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/92-simple-car',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/41-pull-car',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/96-the-little-man-in-the-car',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/56-snowplow-turning',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/77-train',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/74-small-plane',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/19-rotating-plane',
    ],
  },
  {
    id: 'topic-engineering-fun',
    title: '7. Công trình, Đời sống & Trò chơi',
    description: 'Xây cầu treo, cần cẩu tháp, máy móc đời sống, vòng đu quay, máy bắn đá và trò chơi.',
    keys: [
      'wedo2-0-official-lego-core-set-45300/45300-03a-earthquake',
      'wedo2-0-official-lego-core-set-45300/45300-06a-floodgate',
      'wedo2-0-official-lego-core-set-45300/45300-11a-alarm-device',
      'wedo2-0-early-course-12/conver',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/17-suspension-bridge',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/61-tower-crane-full-rotation-version',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/90-smart-trash-can',
      'wedo2-0-advanced-course-100-lessons-pdf-source-code/43-rudolph-santa-claus',
      '18th-bionic-engineering-building-diagram/11-fixed-point-drawing-machine',
      '18th-bionic-engineering-building-diagram/13-goalkeeper',
      'wedo2-0-latest-official-course-24-lessons-including-program/5-sphinx-automatic-turning',
      'wedo2-0-latest-official-course-24-lessons-including-program/15-toushiji',
      'wedo2-0-phoenix-robot-12-lesson/ferris-wheel-lesson-7',
      'wedo2-0-self-developed-course-13-lessons/password-box',
      'wedo2-0-american-course-22-lessons/6',
      'wedo2-0-american-course-22-lessons/7',
      'wedo2-0-american-course-22-lessons/8',
      'wedo2-0-american-course-22-lessons/lao-maozi-course-1',
      'wedo2-0-american-course-22-lessons/lao-maozi-course-3',
      'wedo2-0-american-course-22-lessons/lao-maozi-course-6',
      'wedo2-0-american-course-22-lessons/lao-maozi-course-7',
      'wedo2-0-american-course-22-lessons/lao-maozi-course-8',
    ],
  },
];

export function buildTopicCourses(catalog: Catalog): CourseSummary[] {
  const byKey = new Map<string, LessonSummary>();
  for (const course of catalog.courses) {
    for (const lesson of course.lessons) {
      byKey.set(`${course.id}/${lesson.id}`, {
        ...lesson,
        courseId: course.id,
      });
    }
  }

  const assigned = new Set<string>();
  const result: CourseSummary[] = [];

  for (const topic of TOPICS) {
    const lessons: LessonSummary[] = [];
    for (const key of topic.keys) {
      const found = byKey.get(key);
      if (found && !assigned.has(key)) {
        assigned.add(key);
        lessons.push(found);
      }
    }
    // Also assign remote/library lessons tagged with this topicId (bundled highlights first)
    for (const [key, lesson] of byKey.entries()) {
      if (!assigned.has(key) && lesson.topicId === topic.id) {
        assigned.add(key);
        lessons.push(lesson);
      }
    }
    if (lessons.length > 0) {
      // Keep bundled featured highlights first while preserving relative order
      lessons.sort((a, b) => {
        const aBundled = a.source === 'bundled' ? 0 : 1;
        const bBundled = b.source === 'bundled' ? 0 : 1;
        return aBundled - bBundled;
      });
      result.push({
        id: topic.id,
        title: topic.title,
        description: topic.description,
        cover: lessons[0].cover,
        topicId: topic.id,
        lessonCount: lessons.length,
        lessons,
      });
    }
  }

  // Fallback bucket if new PDFs are added later before updating TOPICS
  const extras: LessonSummary[] = [];
  for (const [key, lesson] of byKey.entries()) {
    if (!assigned.has(key)) {
      extras.push(lesson);
    }
  }
  if (extras.length > 0) {
    result.push({
      id: 'topic-more',
      title: '8. Bài học mở rộng',
      description: 'Các bài lắp ráp mới bổ sung thêm vào thư viện.',
      cover: extras[0].cover,
      lessonCount: extras.length,
      lessons: extras,
    });
  }

  return result;
}
