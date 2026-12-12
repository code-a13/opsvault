package com.opsvault.tablemap;

import com.opsvault.module.ModuleEntity;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "db_tables")
public class DbTableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "module_id", nullable = false)
    private ModuleEntity module;

    @Column(name = "table_name", nullable = false, length = 150)
    private String tableName;

    @Column(name = "columns_text", nullable = false, columnDefinition = "TEXT")
    private String columnsText = "";

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public ModuleEntity getModule() { return module; }
    public void setModule(ModuleEntity module) { this.module = module; }
    public String getTableName() { return tableName; }
    public void setTableName(String tableName) { this.tableName = tableName; }
    public String getColumnsText() { return columnsText; }
    public void setColumnsText(String columnsText) { this.columnsText = columnsText; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}