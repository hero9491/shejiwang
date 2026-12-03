<script setup lang="ts">
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import { ElDropdown, ElDropdownMenu, ElDropdownItem, ElImage, ElMessage, ElMessageBox } from "element-plus";
import { ArrowDownBold, Back } from "@element-plus/icons-vue";
import { serviceConfig, LOGIN_URL } from "@/common/config";
import { useNamespace } from "@/composables";
import { useUserStore } from "@/pinia";

defineOptions({ name: "UserAvatarDropdown" });

const ns = useNamespace("user-avatar-dropdown");

withDefaults(defineProps<{ showAvatar?: boolean }>(), {
  showAvatar: true,
});

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

const { userInfo } = storeToRefs(userStore);

/**
 * 退出登录
 */
const logout = async () => {
  ElMessageBox.confirm("您是否确认退出登录?", "温馨提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning",
  }).then(async () => {
    // 调用退出登录接口
    await userStore.logout();
    // 重定向到登陆页
    router.push(`${LOGIN_URL}?redirect=${route.path}`);

    ElMessage.success("退出登录成功！");
  });
};
</script>

<template>
  <el-dropdown :class="ns.b()" class="customize" trigger="hover">
    <div class="flx-align-center">
      <template v-if="showAvatar">
        <el-image :src="userInfo.avatar" :class="ns.e('avatar')" alt="头像">
          <template #error>
            <el-image :src="serviceConfig.layout.avatar" alt="头像" />
          </template>
        </el-image>

        <span :class="ns.em('avatar', 'username')">{{ userInfo.username }}</span>
      </template>

      <Icon size="1em"><ArrowDownBold /></Icon>
    </div>

    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item :icon="Back" @click="logout">
          退出登录
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<style lang="scss" scoped>
@use "@styles/mixins/bem" as *;

@include b(user-avatar-dropdown) {
  @include e(avatar) {
    width: 35px;
    height: 35px;
    cursor: pointer;
    border-radius: 50%;

    @include m(username) {
      display: inline-block;
      margin: 0 7px 0 9px;
      font-size: 14px;
      cursor: pointer;
      user-select: none;
    }
  }
}
</style>
