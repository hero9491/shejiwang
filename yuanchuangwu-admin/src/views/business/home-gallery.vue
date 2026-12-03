<script setup lang="ts" name="HomeGallery">
import { computed, onMounted, ref } from "vue";
import { ArrowDown, ArrowUp, RefreshLeft } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import { http } from "@/common/http";

type GallerySlot = { id: number; workId: number | null; enabled: boolean; presetImage: string };
type WorkOption = { id: number; title: string; cover: string; category: string };

const loading = ref(false);
const saving = ref(false);
const slots = ref<GallerySlot[]>([]);
const works = ref<WorkOption[]>([]);
const workMap = computed(() => new Map(works.value.map(work => [work.id, work])));
const enabledCount = computed(() => slots.value.filter(slot => slot.enabled).length);

const preview = (slot: GallerySlot) => (slot.workId ? workMap.value.get(slot.workId)?.cover : "") || slot.presetImage;
const selectedWork = (slot: GallerySlot) => (slot.workId ? workMap.value.get(slot.workId) : undefined);

const load = async () => {
  loading.value = true;
  try {
    const data = await http.get<{ slots: GallerySlot[]; works: WorkOption[] }>("/admin/home-gallery");
    slots.value = data.slots;
    works.value = data.works;
  } finally {
    loading.value = false;
  }
};

const move = (index: number, direction: -1 | 1) => {
  const target = index + direction;
  if (target < 0 || target >= slots.value.length) return;
  [slots.value[index], slots.value[target]] = [slots.value[target], slots.value[index]];
};

const save = async () => {
  saving.value = true;
  try {
    await http.request({
      url: "/admin/home-gallery",
      method: "patch",
      data: slots.value.map(({ id, workId, enabled }) => ({ id, workId, enabled })),
    });
    ElMessage.success("首页滚动展示图已保存");
    await load();
  } finally {
    saving.value = false;
  }
};

onMounted(load);
</script>

<template>
  <div class="gallery-page" v-loading="loading">
    <header class="gallery-heading">
      <div>
        <h1>首页滚动展示图</h1>
        <p>当前上架 {{ enabledCount }} / {{ slots.length }} 张</p>
      </div>
      <el-button type="primary" :loading="saving" @click="save">保存配置</el-button>
    </header>

    <el-alert
      title="选择作品后将使用作品封面，点击前台展示图可进入作品详情；恢复预设后使用原展示图。"
      type="info"
      :closable="false"
      show-icon
    />

    <div class="gallery-list">
      <div v-for="(slot, index) in slots" :key="slot.id" class="gallery-row" :class="{ offline: !slot.enabled }">
        <div class="position">{{ String(index + 1).padStart(2, "0") }}</div>
        <img :src="preview(slot)" :alt="selectedWork(slot)?.title || `预设展示图 ${slot.id}`" />
        <div class="gallery-control">
          <strong>{{ selectedWork(slot)?.title || `预设展示图 ${slot.id}` }}</strong>
          <span>{{ selectedWork(slot)?.category || "原始预设素材" }}</span>
          <el-select v-model="slot.workId" clearable filterable placeholder="选择已上线作品" style="width: 100%">
            <el-option
              v-for="work in works"
              :key="work.id"
              :label="`${work.title} · ${work.category}`"
              :value="work.id"
            >
              <div class="work-option">
                <img :src="work.cover" :alt="work.title" />
                <span>{{ work.title }}</span>
              </div>
            </el-option>
          </el-select>
        </div>
        <el-button :icon="RefreshLeft" circle title="恢复预设图" :disabled="!slot.workId" @click="slot.workId = null" />
        <div class="sort-actions">
          <el-button :icon="ArrowUp" circle title="上移" :disabled="index === 0" @click="move(index, -1)" />
          <el-button
            :icon="ArrowDown"
            circle
            title="下移"
            :disabled="index === slots.length - 1"
            @click="move(index, 1)"
          />
        </div>
        <el-switch
          v-model="slot.enabled"
          inline-prompt
          active-text="上架"
          inactive-text="下架"
          style="--el-switch-on-color: #13a36f"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.gallery-page {
  padding: 20px;
}
.gallery-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}
.gallery-heading h1 {
  margin: 0 0 6px;
  font-size: 24px;
}
.gallery-heading p {
  margin: 0;
  color: var(--el-text-color-secondary);
}
.gallery-list {
  margin-top: 18px;
  border-top: 1px solid var(--el-border-color-light);
}
.gallery-row {
  display: grid;
  grid-template-columns: 44px 180px minmax(260px, 1fr) 40px 92px 72px;
  gap: 16px;
  align-items: center;
  padding: 14px 0;
  border-bottom: 1px solid var(--el-border-color-light);
  transition: opacity 0.2s;
}
.gallery-row.offline {
  opacity: 0.55;
}
.position {
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}
.gallery-row > img {
  width: 180px;
  aspect-ratio: 14 / 9;
  border-radius: 6px;
  object-fit: cover;
  background: var(--el-fill-color-light);
}
.gallery-control {
  min-width: 0;
}
.gallery-control strong,
.gallery-control span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gallery-control strong {
  margin-bottom: 3px;
}
.gallery-control > span {
  margin-bottom: 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.sort-actions {
  display: flex;
  gap: 6px;
}
.sort-actions .el-button + .el-button {
  margin-left: 0;
}
.work-option {
  display: flex;
  align-items: center;
  gap: 10px;
}
.work-option img {
  width: 32px;
  height: 32px;
  border-radius: 4px;
  object-fit: cover;
}
@media (max-width: 900px) {
  .gallery-row {
    grid-template-columns: 32px 120px minmax(180px, 1fr) 40px 40px;
    gap: 10px;
  }
  .gallery-row > img {
    width: 120px;
  }
  .sort-actions {
    flex-direction: column;
  }
}
</style>
