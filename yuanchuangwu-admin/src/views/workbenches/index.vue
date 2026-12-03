<script setup lang="ts" name="Home">
import { User, Goods, Tickets, Document } from "@element-plus/icons-vue";
import { markRaw, onMounted, ref } from "vue";
import { http } from "@/common/http";

const dashboard = ref({ users: 0, dailyActive: 0, weeklyActive: 0, works: 0, bounties: 0, developers: [] as any[] });
const metrics = [
  { label: "用户总数", key: "users", icon: markRaw(User) },
  { label: "日活跃用户", key: "dailyActive", icon: markRaw(Document) },
  { label: "近 7 日活跃用户", key: "weeklyActive", icon: markRaw(Document) },
  { label: "作品总数", key: "works", icon: markRaw(Goods) },
  { label: "悬赏总数", key: "bounties", icon: markRaw(Tickets) },
];
onMounted(async () => {
  dashboard.value = await http.get("/admin/dashboard");
});
const formatDateTime = (value?: string) => (value ? new Date(value).toLocaleString("zh-CN", { hour12: false }) : "-");
</script>

<template>
  <div class="overview">
    <div class="overview__heading">
      <div>
        <h1>数据概览</h1>
        <p>源创坞平台运营数据</p>
      </div>
      <el-tag type="success" effect="plain">实时数据</el-tag>
    </div>
    <div class="overview__metrics">
      <div v-for="item in metrics" :key="item.label" class="tk-card-minimal metric">
        <el-icon :size="24"><component :is="item.icon" /></el-icon>
        <div>
          <span>{{ item.label }}</span>
          <strong>{{ dashboard[item.key as keyof typeof dashboard] }}</strong>
        </div>
      </div>
    </div>
    <div class="tk-card-minimal overview__empty">
      <h2>开发者联系数排行</h2>
      <el-table :data="dashboard.developers">
        <el-table-column prop="nickname" label="开发者" />
        <el-table-column prop="totalContacts" label="总联系数" />
        <el-table-column label="注册时间">
          <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<style scoped lang="scss">
.overview {
  display: grid;
  gap: 16px;
}
.overview__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.overview__heading h1 {
  margin: 0 0 6px;
  font-size: 22px;
}
.overview__heading p {
  margin: 0;
  color: var(--el-text-color-secondary);
}
.overview__metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}
.metric {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 92px;
}
.metric .el-icon {
  color: var(--el-color-primary);
}
.metric div {
  display: grid;
  gap: 6px;
}
.metric span {
  color: var(--el-text-color-secondary);
}
.metric strong {
  font-size: 24px;
}
.overview__empty h2 {
  margin: 0;
  font-size: 16px;
}
@media (max-width: 900px) {
  .overview__metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 520px) {
  .overview__metrics {
    grid-template-columns: 1fr;
  }
}
</style>
