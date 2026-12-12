package com.opsvault.tablemap;

import jakarta.persistence.*;

@Entity
@Table(name = "table_mappings")
public class TableMappingEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "source_table_id", nullable = false)
    private DbTableEntity sourceTable;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "target_table_id", nullable = false)
    private DbTableEntity targetTable;

    @Column(name = "relation_type", nullable = false, length = 20)
    private String relationType;

    @Column(name = "join_column", nullable = false, length = 200)
    private String joinColumn;

    @Column(columnDefinition = "TEXT")
    private String notes;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public DbTableEntity getSourceTable() { return sourceTable; }
    public void setSourceTable(DbTableEntity sourceTable) { this.sourceTable = sourceTable; }
    public DbTableEntity getTargetTable() { return targetTable; }
    public void setTargetTable(DbTableEntity targetTable) { this.targetTable = targetTable; }
    public String getRelationType() { return relationType; }
    public void setRelationType(String relationType) { this.relationType = relationType; }
    public String getJoinColumn() { return joinColumn; }
    public void setJoinColumn(String joinColumn) { this.joinColumn = joinColumn; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}