package com.opsvault.tablemap;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

public class TableMapDto {

    public record DbTableRequest(
            @NotNull(message = "moduleId is required") Long moduleId,
            @NotBlank(message = "tableName is required") String tableName,
            String columnsText,
            String description
    ) {}

    public record DbTableResponse(
            Long id,
            Long moduleId,
            String moduleName,
            String tableName,
            String columnsText,
            String description,
            LocalDateTime updatedAt
    ) {}

    public record MappingRequest(
            @NotNull(message = "sourceTableId is required") Long sourceTableId,
            @NotNull(message = "targetTableId is required") Long targetTableId,
            @NotBlank(message = "relationType is required") String relationType,
            @NotBlank(message = "joinColumn is required") String joinColumn,
            String notes
    ) {}

    public record MappingResponse(
            Long id,
            Long sourceTableId,
            String sourceTableName,
            Long sourceModuleId,
            String sourceModuleName,
            Long targetTableId,
            String targetTableName,
            Long targetModuleId,
            String targetModuleName,
            String relationType,
            String joinColumn,
            String notes
    ) {}
}